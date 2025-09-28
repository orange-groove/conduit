import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Modal,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../services/api';
import { EventInvitation, EventParticipants, User } from '../../types';

type EventInvitationsRouteProp = RouteProp<RootStackParamList, 'EventInvitations'>;

const EventInvitationsScreen: React.FC = () => {
  const [participants, setParticipants] = useState<EventParticipants | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [inviting, setInviting] = useState(false);
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const route = useRoute<EventInvitationsRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { eventId } = route.params;

  useEffect(() => {
    loadParticipants();
  }, [eventId]);

  const loadParticipants = async () => {
    try {
      setLoading(true);
      const data = await apiClient.getEventParticipants(eventId);
      console.log('👥 Event participants data:', JSON.stringify(data, null, 2));
      
      // Temporary workaround: fetch user data for invitations that don't have invitee populated
      if (data.invitations && data.invitations.length > 0) {
        console.log('👥 First invitation:', data.invitations[0]);
        console.log('👥 Invitee data:', data.invitations[0].invitee);
        console.log('👥 Invitee ID:', data.invitations[0].invitee_id);
        
        // Check if invitee data is missing and fetch it
        const enrichedInvitations = await Promise.all(
          data.invitations.map(async (invitation) => {
            if (!invitation.invitee && invitation.invitee_id) {
              try {
                console.log('🔍 Fetching user data for invitee_id:', invitation.invitee_id);
                // Try to get user by ID - this endpoint might not exist yet
                const user = await apiClient.getUserById(invitation.invitee_id);
                return { ...invitation, invitee: user };
              } catch (error) {
                console.log('❌ Could not fetch user data for invitee_id:', invitation.invitee_id);
                // Create a mock user object with the ID
                const mockUser = {
                  id: invitation.invitee_id,
                  email: 'unknown@example.com',
                  full_name: 'Unknown User',
                  avatar_url: null,
                  phone_number: null,
                  role: 'user' as const,
                  is_active: true,
                  last_seen: null,
                  created_at: new Date().toISOString(),
                  updated_at: null
                };
                return { ...invitation, invitee: mockUser };
              }
            }
            return invitation;
          })
        );
        
        data.invitations = enrichedInvitations;
      }
      
      setParticipants(data);
    } catch (error) {
      console.error('Error loading participants:', error);
      Alert.alert('Error', 'Failed to load participants');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadParticipants();
    setRefreshing(false);
  };

  const searchUsers = async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      setShowSuggestions(false);
      return;
    }

    try {
      setSearching(true);
      setShowSuggestions(true);
      console.log('🔍 Searching for users with query:', query);
      
      // Use the search endpoint for partial matches
      const users = await apiClient.searchUsers(query);
      console.log('👤 Found users:', users);
      setSearchResults(users);
    } catch (error) {
      console.error('❌ Error searching users:', error);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const selectUser = (user: User) => {
    setSelectedUser(user);
    setInviteEmail(user.email);
    setSearchResults([]);
    setShowSuggestions(false);
  };

  const sendInvitation = async () => {
    if (!selectedUser) {
      Alert.alert('Error', 'Please select a user to invite');
      return;
    }

    try {
      setInviting(true);
      
      await apiClient.createInvitation({
        event_id: eventId,
        invitee_id: selectedUser.id,
        message: inviteMessage.trim() || undefined,
      });

      Alert.alert('Success', `Invitation sent to ${selectedUser.full_name}`);
      setShowInviteModal(false);
      setInviteEmail('');
      setInviteMessage('');
      setSelectedUser(null);
      setSearchResults([]);
      setShowSuggestions(false);
      await loadParticipants();
    } catch (error) {
      console.error('❌ Error sending invitation:', error);
      console.error('❌ Error details:', JSON.stringify(error, null, 2));
      
      if (error instanceof Error) {
        if (error.message.includes('404') || error.message.includes('User not found')) {
          Alert.alert('User Not Found', 'No user found with that email address. Please check the email and try again.');
        } else if (error.message.includes('400')) {
          Alert.alert('Invalid Request', 'The invitation request was invalid. Please try again.');
        } else if (error.message.includes('500')) {
          Alert.alert('Server Error', 'There was a server error. Please try again later.');
        } else {
          Alert.alert('Error', `Failed to send invitation: ${error.message}`);
        }
      } else {
        Alert.alert('Error', 'Failed to send invitation. Please check the console for details.');
      }
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveParticipant = async (participantId: string, participantName: string) => {
    Alert.alert(
      'Remove Participant',
      `Are you sure you want to remove ${participantName} from this event?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.removeEventParticipant(eventId, participantId);
              Alert.alert('Success', 'Participant removed successfully');
              loadParticipants(); // Refresh the list
            } catch (error) {
              console.error('Error removing participant:', error);
              Alert.alert('Error', 'Failed to remove participant');
            }
          },
        },
      ]
    );
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getUserInitial = (invitation: EventInvitation) => {
    console.log('🔤 Getting initial for invitation:', {
      invitee: invitation.invitee,
      invitee_id: invitation.invitee_id,
      has_full_name: !!invitation.invitee?.full_name
    });
    
    if (invitation.invitee?.full_name) {
      const initial = invitation.invitee.full_name.charAt(0).toUpperCase();
      console.log('🔤 Using full name initial:', initial);
      return initial;
    }
    console.log('🔤 No full name, using fallback: U');
    return 'U';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return '#FF9500';
      case 'accepted': return '#34C759';
      case 'declined': return '#FF3B30';
      default: return '#8E8E93';
    }
  };

  const renderParticipant = ({ item }: { item: User }) => (
    <View style={styles.participantCard}>
      <TouchableOpacity 
        style={styles.participantInfo}
        onPress={() => {
          // Don't navigate to your own profile
          if (item.id === user?.id) {
            navigation.navigate('Main', { screen: 'Profile' });
          } else {
            navigation.navigate('UserProfile', { 
              userId: item.id, 
              userName: item.full_name 
            });
          }
        }}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {item.full_name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.participantDetails}>
          <Text style={styles.participantName}>{item.full_name}</Text>
          <Text style={styles.participantEmail}>{item.email}</Text>
        </View>
      </TouchableOpacity>
      
      <View style={styles.participantActions}>
        <View style={styles.participantStatus}>
          <Text style={styles.statusText}>Participant</Text>
        </View>
        
        {/* Remove button for event owner */}
        {(() => {
          // For now, show remove button for all participants except yourself
          // TODO: Add proper event owner check when backend provides event details
          const isNotSelf = item.id !== user?.id;
          const shouldShow = isNotSelf;
          console.log('🔍 Remove button debug:', {
            isNotSelf,
            shouldShow,
            userId: user?.id,
            itemId: item.id
          });
          return shouldShow;
        })() && (
          <TouchableOpacity
            style={styles.removeButton}
            onPress={() => handleRemoveParticipant(item.id, item.full_name)}
          >
            <Text style={styles.removeButtonText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderInvitation = ({ item }: { item: EventInvitation }) => (
    <View style={styles.invitationCard}>
      <View style={styles.invitationHeader}>
        <View style={styles.invitationInfo}>
          <View style={styles.inviteeInfo}>
            <View style={styles.inviteeAvatar}>
              <Text style={styles.inviteeAvatarText}>
                {getUserInitial(item)}
              </Text>
            </View>
            <View style={styles.inviteeDetails}>
              <Text style={styles.inviteeName}>{item.invitee?.full_name || item.invitee_id || 'Unknown'}</Text>
              <Text style={styles.invitationDate}>
                Invited {formatDate(item.created_at)}
              </Text>
            </View>
          </View>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
          <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
        </View>
      </View>

      {item.message && (
        <Text style={styles.invitationMessage}>"{item.message}"</Text>
      )}

      {item.responded_at && (
        <Text style={styles.respondedDate}>
          Responded {formatDate(item.responded_at)}
        </Text>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading participants...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Event Participants</Text>
        <TouchableOpacity
          style={styles.inviteButton}
          onPress={() => setShowInviteModal(true)}
        >
          <Text style={styles.inviteButtonText}>+ Invite</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={[
          ...(participants?.participants || []).map(p => ({ ...p, type: 'participant' })),
          // Also show accepted invitations as participants
          ...(participants?.invitations || [])
            .filter(inv => inv.status === 'accepted' && inv.invitee)
            .map(inv => ({ ...inv.invitee, type: 'participant' })),
          // Show pending/declined invitations separately
          ...(participants?.invitations || [])
            .filter(inv => inv.status !== 'accepted')
            .map(i => ({ ...i, type: 'invitation' })),
        ]}
        renderItem={({ item }) => {
          if (item.type === 'participant') {
            return renderParticipant({ item: item as User });
          } else {
            return renderInvitation({ item: item as EventInvitation });
          }
        }}
        keyExtractor={(item, index) => `${item.type}-${index}`}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.listContainer}
      />

      {/* Invite Modal */}
      <Modal
        visible={showInviteModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setShowInviteModal(false)}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Invite to Event</Text>
            <TouchableOpacity
              style={[styles.sendButton, inviting && styles.sendButtonDisabled]}
              onPress={sendInvitation}
              disabled={inviting}
            >
              <Text style={styles.sendButtonText}>
                {inviting ? 'Sending...' : 'Send'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.modalContent}>
            <Text style={styles.inputLabel}>Search Users</Text>
            <TextInput
              style={styles.textInput}
              value={inviteEmail}
              onChangeText={(text) => {
                setInviteEmail(text);
                searchUsers(text);
              }}
              placeholder="Type email address to search..."
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            {searching && (
              <View style={styles.searchingContainer}>
                <ActivityIndicator size="small" color="#007AFF" />
                <Text style={styles.searchingText}>Searching...</Text>
              </View>
            )}

            {showSuggestions && searchResults.length > 0 && (
              <View style={styles.searchResults}>
                {searchResults.map((user) => (
                  <TouchableOpacity
                    key={user.id}
                    style={styles.searchResultItem}
                    onPress={() => selectUser(user)}
                  >
                    <View style={styles.userAvatar}>
                      <Text style={styles.userAvatarText}>
                        {user.full_name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={styles.userInfo}>
                      <Text style={styles.userName}>{user.full_name}</Text>
                      <Text style={styles.userEmail}>{user.email}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {showSuggestions && searchResults.length === 0 && !searching && inviteEmail.length >= 2 && (
              <View style={styles.noResultsContainer}>
                <Text style={styles.noResultsText}>No user found with that email</Text>
              </View>
            )}

            {selectedUser && (
              <View style={styles.selectedUser}>
                <Text style={styles.selectedUserLabel}>Selected:</Text>
                <View style={styles.selectedUserInfo}>
                  <View style={styles.userAvatar}>
                    <Text style={styles.userAvatarText}>
                      {selectedUser.full_name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.userInfo}>
                    <Text style={styles.userName}>{selectedUser.full_name}</Text>
                    <Text style={styles.userEmail}>{selectedUser.email}</Text>
                  </View>
                </View>
              </View>
            )}

            <Text style={styles.inputLabel}>Message (Optional)</Text>
            <TextInput
              style={[styles.textInput, styles.messageInput]}
              value={inviteMessage}
              onChangeText={setInviteMessage}
              placeholder="Add a personal message..."
              multiline
              numberOfLines={3}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666666',
  },
  header: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E7',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1D1D1F',
  },
  inviteButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  inviteButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  listContainer: {
    padding: 16,
  },
  participantCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  participantInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  participantDetails: {
    flex: 1,
  },
  participantName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 2,
  },
  participantEmail: {
    fontSize: 14,
    color: '#666666',
  },
  participantStatus: {
    backgroundColor: '#34C759',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  invitationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  invitationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  invitationInfo: {
    flex: 1,
    marginRight: 12,
  },
  inviteeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inviteeAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  inviteeAvatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  inviteeDetails: {
    flex: 1,
  },
  inviteeName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 2,
  },
  invitationDate: {
    fontSize: 12,
    color: '#8E8E93',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  invitationMessage: {
    fontSize: 14,
    color: '#666666',
    fontStyle: 'italic',
    marginBottom: 8,
    backgroundColor: '#F5F5F5',
    padding: 8,
    borderRadius: 8,
  },
  respondedDate: {
    fontSize: 12,
    color: '#8E8E93',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  modalHeader: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E7',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cancelButton: {
    paddingVertical: 8,
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#007AFF',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
  },
  sendButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#8E8E93',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalContent: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 8,
    marginTop: 16,
  },
  textInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E7',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#1D1D1F',
  },
  messageInput: {
    height: 80,
    textAlignVertical: 'top',
  },
  searchingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    marginTop: 8,
  },
  searchingText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#666666',
  },
  searchResults: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E5E7',
    marginTop: 8,
    maxHeight: 200,
  },
  searchResultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F5',
  },
  userAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  userAvatarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1D1D1F',
    marginBottom: 2,
  },
  userEmail: {
    fontSize: 14,
    color: '#666666',
  },
  selectedUser: {
    backgroundColor: '#F0F8FF',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  selectedUserLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#007AFF',
    marginBottom: 8,
  },
  selectedUserInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  noResultsContainer: {
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    alignItems: 'center',
  },
  noResultsText: {
    fontSize: 14,
    color: '#666666',
    fontStyle: 'italic',
  },
  participantActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  removeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FF3B30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
});

export default EventInvitationsScreen;
