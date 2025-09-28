import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { Event } from '../../types';
import { apiClient } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

type EventDetailsScreenNavigationProp = StackNavigationProp<RootStackParamList, 'EventDetails'>;
type EventDetailsScreenRouteProp = RouteProp<RootStackParamList, 'EventDetails'>;

const EventDetailsScreen: React.FC = () => {
  const [event, setEvent] = useState<Event | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const navigation = useNavigation<EventDetailsScreenNavigationProp>();
  const route = useRoute<EventDetailsScreenRouteProp>();
  const { user } = useAuth();
  const { eventId } = route.params;

  const loadEvent = async () => {
    try {
      const eventData = await apiClient.getEvent(eventId);
      setEvent(eventData);
    } catch (error) {
      Alert.alert('Error', 'Failed to load event details');
      navigation.goBack();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEvent();
  }, [eventId]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleOpenChat = () => {
    navigation.navigate('GroupChat', { eventId });
  };

  const handleOpenMap = () => {
    navigation.navigate('Map', { eventId });
  };

  const handleStartVideoCall = async () => {
    try {
      console.log('📞 Getting video call for event:', eventId);
      const call = await apiClient.getVideoCallByEvent(eventId);
      console.log('📞 Found video call:', call.id);
      navigation.navigate('VideoCall', { callId: call.id });
    } catch (error) {
      console.error('❌ Error getting video call:', error);
      if ((error as any)?.status === 404) {
        if (isCreator) {
          // Only the event creator can create a video call
          try {
            console.log('📞 Creating video call for event...');
            const newCall = await apiClient.createVideoCall(eventId, true);
            console.log('📞 Created video call:', newCall.id);
            navigation.navigate('VideoCall', { callId: newCall.id });
          } catch (createError) {
            console.error('❌ Error creating video call:', createError);
            Alert.alert('Error', 'Failed to create video call for this event.');
          }
        } else {
          Alert.alert('Video Call Not Available', 'No video call has been created for this event yet. Only the event creator can start a video call.');
        }
      } else if ((error as any)?.status === 403 || (error as any)?.message?.includes('Access denied')) {
        Alert.alert('Access Denied', 'You are not a participant in this event. Please make sure you have accepted the event invitation.');
      } else {
        Alert.alert('Error', `Failed to join video call: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
  };

  if (isLoading || !event) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading...</Text>
      </View>
    );
  }

  const isCreator = user?.id === event.creator_id;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{event.title}</Text>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(event.status) }]}>
          <Text style={styles.statusText}>{event.status}</Text>
        </View>
      </View>

      {event.description && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Description</Text>
          <Text style={styles.description}>{event.description}</Text>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Event Details</Text>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Start:</Text>
          <Text style={styles.detailValue}>{formatDate(event.start_date)}</Text>
        </View>
        {event.end_date && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>End:</Text>
            <Text style={styles.detailValue}>{formatDate(event.end_date)}</Text>
          </View>
        )}
        {event.location && (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Location:</Text>
            <Text style={styles.detailValue}>{event.location}</Text>
          </View>
        )}
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Participants:</Text>
          <Text style={styles.detailValue}>{event.participant_count}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Privacy:</Text>
          <Text style={styles.detailValue}>{event.is_private ? 'Private' : 'Public'}</Text>
        </View>
      </View>

      <View style={styles.actionsSection}>
        <Text style={styles.sectionTitle}>Actions</Text>
        
        <TouchableOpacity style={styles.actionButton} onPress={handleOpenChat}>
          <View style={styles.actionButtonContent}>
            <Ionicons name="chatbubbles" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>Group Chat</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={handleOpenMap}>
          <View style={styles.actionButtonContent}>
            <Ionicons name="map" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>View Map</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={handleStartVideoCall}>
          <View style={styles.actionButtonContent}>
            <Ionicons name="videocam" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>Join Video Call</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.actionButton}
          onPress={() => navigation.navigate('EventAgenda', { eventId })}
        >
          <View style={styles.actionButtonContent}>
            <Ionicons name="calendar" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>View Agenda</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.actionButton}
          onPress={() => navigation.navigate('EventInvitations', { eventId })}
        >
          <View style={styles.actionButtonContent}>
            <Ionicons name="people" size={24} color="#007AFF" />
            <Text style={styles.actionButtonText}>Manage Participants</Text>
          </View>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const getStatusColor = (status: string) => {
  switch (status) {
    case 'active':
      return '#34C759';
    case 'completed':
      return '#8E8E93';
    case 'cancelled':
      return '#FF3B30';
    default:
      return '#007AFF';
  }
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
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1D1D1F',
    flex: 1,
    marginRight: 12,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    textTransform: 'capitalize',
  },
  section: {
    backgroundColor: '#FFFFFF',
    marginTop: 12,
    padding: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 12,
  },
  description: {
    fontSize: 16,
    color: '#666666',
    lineHeight: 22,
  },
  detailRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1D1D1F',
    width: 100,
  },
  detailValue: {
    fontSize: 16,
    color: '#666666',
    flex: 1,
  },
  actionsSection: {
    backgroundColor: '#FFFFFF',
    marginTop: 12,
    padding: 20,
    marginBottom: 20,
  },
  actionButton: {
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  actionButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#007AFF',
    marginLeft: 12,
  },
});

export default EventDetailsScreen;
