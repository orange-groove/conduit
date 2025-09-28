import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, useNavigation } from '@react-navigation/native';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { AgendaItem, CreateAgendaItemRequest, Event } from '../../types';
import { apiClient } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { SafeAreaView } from 'react-native-safe-area-context';

type EventAgendaScreenRouteProp = RouteProp<RootStackParamList, 'EventAgenda'>;

const EventAgendaScreen: React.FC = () => {
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [event, setEvent] = useState<Event | null>(null);
  const [newItem, setNewItem] = useState<Partial<CreateAgendaItemRequest>>({
    title: '',
    description: '',
    start_time: '',
    end_time: '',
    location: '',
    is_all_day: false,
  });

  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());

  const route = useRoute<EventAgendaScreenRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { eventId } = route.params;

  useEffect(() => {
    loadEventAndAgenda();
  }, [eventId]);

  // Listen for navigation parameters to show add modal
  useEffect(() => {
    const params = route.params as any;
    if (params?.showAddModal) {
      setShowAddModal(true);
    }
  }, [route.params, navigation]);

  const loadEventAndAgenda = async () => {
    try {
      // Load event details first
      const eventData = await apiClient.getEvent(eventId);
      setEvent(eventData);
      console.log('📅 Event details:', eventData);
      console.log('📅 Event creator:', eventData.creator_id);
      console.log('📅 Current user:', user?.id);
      console.log('📅 Is current user the creator?', eventData.creator_id === user?.id);
    } catch (error) {
      console.error('📅 Error loading event:', error);
    }
    
    // Then load agenda items
    await loadAgendaItems();
  };

  const loadAgendaItems = async () => {
    try {
      setLoading(true);
      console.log('📅 Loading agenda for event:', eventId);
      console.log('📅 Current user:', user?.id);
      
      // First, let's check if we can get event participants to debug the issue
      try {
        const participants = await apiClient.getEventParticipants(eventId);
        console.log('📅 Event participants:', participants);
        console.log('📅 Is current user in participants?', participants.participants?.some(p => p.id === user?.id));
        console.log('📅 Is current user in accepted invitations?', participants.invitations?.some(inv => inv.invitee_id === user?.id && inv.status === 'accepted'));
      } catch (participantError) {
        console.log('📅 Could not load participants:', participantError);
      }
      
      const items = await apiClient.getEventAgenda(eventId);
      console.log('📅 Loaded agenda items:', items.length);
      // Sort by start time
      const sortedItems = items.sort((a, b) => 
        new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      );
      setAgendaItems(sortedItems);
    } catch (error) {
      console.error('📅 Error loading agenda items:', error);
      console.error('📅 Error details:', {
        message: (error as any)?.message,
        status: (error as any)?.status,
        eventId,
        userId: user?.id
      });
      
      // Check if user is the creator but not recognized as participant
      const isCreator = event?.creator_id === user?.id;
      if (isCreator) {
        Alert.alert(
          'Access Denied', 
          'You are the event creator but the backend is not recognizing you as a participant. This is a backend issue that needs to be fixed.',
          [
            { text: 'OK', style: 'default' }
          ]
        );
      } else {
        Alert.alert('Error', 'Failed to load agenda items. You may not be a participant in this event.');
      }
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadAgendaItems();
    setRefreshing(false);
  };

  const handleAddItem = async () => {
    if (!newItem.title?.trim()) {
      Alert.alert('Error', 'Please enter a title');
      return;
    }

    if (!newItem.start_time) {
      Alert.alert('Error', 'Please select a start time');
      return;
    }

    // Validate that end time is after start time if provided
    if (newItem.end_time && newItem.end_time.trim() && new Date(newItem.end_time) <= new Date(newItem.start_time)) {
      Alert.alert('Error', 'End time must be after start time');
      return;
    }

    try {
      const agendaData: CreateAgendaItemRequest = {
        event_id: eventId,
        title: newItem.title.trim(),
        description: newItem.description?.trim(),
        start_time: newItem.start_time,
        end_time: newItem.end_time && newItem.end_time.trim() ? newItem.end_time : undefined,
        location: newItem.location?.trim(),
        is_all_day: newItem.is_all_day || false,
      };

      console.log('📅 Creating agenda item with data:', agendaData);
      console.log('📅 Start time type:', typeof newItem.start_time, newItem.start_time);
      console.log('📅 End time type:', typeof newItem.end_time, newItem.end_time);
      console.log('📅 Event ID:', eventId);
      console.log('📅 Full agendaData object:', JSON.stringify(agendaData, null, 2));

      const createdItem = await apiClient.createAgendaItem(agendaData);
      setAgendaItems(prev => [...prev, createdItem].sort((a, b) => 
        new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      ));
      setShowAddModal(false);
      setNewItem({
        title: '',
        description: '',
        start_time: '',
        end_time: '',
        location: '',
        is_all_day: false,
      });
      // Reset date picker states
      setStartDate(new Date());
      setEndDate(new Date());
     
    } catch (error) {
      console.error('Error creating agenda item:', error);
      Alert.alert('Error', 'Failed to create agenda item');
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    Alert.alert(
      'Delete Agenda Item',
      'Are you sure you want to delete this agenda item?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.deleteAgendaItem(itemId);
              setAgendaItems(prev => prev.filter(item => item.id !== itemId));
            } catch (error) {
              console.error('Error deleting agenda item:', error);
              Alert.alert('Error', 'Failed to delete agenda item');
            }
          },
        },
      ]
    );
  };

  

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatDateForAPI = (date: Date) => {
    return date.toISOString();
  };

  const formatDateForDisplay = (date: Date) => {
    return date.toLocaleString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleStartDateChange = (event: any, selectedDate?: Date) => {
    if (selectedDate) {
      setStartDate(selectedDate);
      setNewItem(prev => ({ 
        ...prev, 
        start_time: selectedDate.toISOString() 
      }));
    }
  };

  const handleEndDateChange = (event: any, selectedDate?: Date) => {
    if (selectedDate) {
      setEndDate(selectedDate);
      setNewItem(prev => ({ 
        ...prev, 
        end_time: selectedDate.toISOString() 
      }));
    }
  };

  // Group agenda items by day
  const groupAgendaItemsByDay = (items: AgendaItem[]) => {
    const grouped: { [key: string]: AgendaItem[] } = {};
    
    items.forEach(item => {
      const date = new Date(item.start_time);
      const dayKey = date.toDateString(); // e.g., "Mon Sep 28 2025"
      
      if (!grouped[dayKey]) {
        grouped[dayKey] = [];
      }
      grouped[dayKey].push(item);
    });
    
    // Sort days chronologically
    const sortedDays = Object.keys(grouped).sort((a, b) => 
      new Date(a).getTime() - new Date(b).getTime()
    );
    
    return sortedDays.map(dayKey => ({
      day: dayKey,
      items: grouped[dayKey].sort((a, b) => 
        new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      )
    }));
  };

  const formatDayHeader = (dayString: string) => {
    const date = new Date(dayString);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Check if it's today
    if (date.toDateString() === today.toDateString()) {
      return 'Today';
    }
    
    // Check if it's tomorrow
    if (date.toDateString() === tomorrow.toDateString()) {
      return 'Tomorrow';
    }
    
    // Format as weekday, month day
    return date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric'
    });
  };

  const renderDaySection = (dayData: { day: string; items: AgendaItem[] }) => (
    <View key={dayData.day} style={styles.daySection}>
      <View style={styles.dayHeader}>
        <Text style={styles.dayTitle}>{formatDayHeader(dayData.day)}</Text>
        <Text style={styles.dayDate}>
          {new Date(dayData.day).toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
          })}
        </Text>
      </View>
      
      {dayData.items.map((item) => renderAgendaItem(item))}
    </View>
  );

  const renderAgendaItem = (item: AgendaItem) => {
    const isCreator = user?.id === item.creator_id;
    const endDate = item.end_time ? new Date(item.end_time) : null;

    return (
      <View key={item.id} style={styles.agendaItem}>
        <View style={styles.agendaItemHeader}>
          <View style={styles.timeContainer}>
            <Ionicons name="time-outline" size={16} color="#007AFF" />
            <Text style={styles.timeText}>
              {formatTime(item.start_time)}
              {endDate && ` - ${formatTime(item.end_time!)}`}
            </Text>
          </View>
          {isCreator && (
            <TouchableOpacity
              onPress={() => handleDeleteItem(item.id)}
              style={styles.deleteButton}
            >
              <Ionicons name="trash-outline" size={16} color="#FF3B30" />
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.agendaTitle}>{item.title}</Text>
        
        {item.description && (
          <Text style={styles.agendaDescription} numberOfLines={3} ellipsizeMode="tail">
            {item.description}
          </Text>
        )}

        {item.location && (
          <View style={styles.locationContainer}>
            <Ionicons name="location-outline" size={16} color="#8E8E93" />
            <Text style={styles.locationText}>{item.location}</Text>
          </View>
        )}

        {item.is_all_day && (
          <View style={styles.allDayContainer}>
            <Ionicons name="calendar-outline" size={16} color="#34C759" />
            <Text style={styles.allDayText}>All Day</Text>
          </View>
        )}
      </View>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="calendar-outline" size={64} color="#8E8E93" />
      <Text style={styles.emptyTitle}>No Agenda Items</Text>
      <Text style={styles.emptyDescription}>
        Add agenda items to organize your event schedule
      </Text>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading agenda...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const groupedAgendaItems = groupAgendaItemsByDay(agendaItems);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={agendaItems.length === 0 ? styles.emptyContainer : styles.listContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        showsVerticalScrollIndicator={false}
      >
        {agendaItems.length === 0 ? (
          renderEmptyState()
        ) : (
          groupedAgendaItems.map(renderDaySection)
        )}
      </ScrollView>

      {/* Add Agenda Item Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowAddModal(false);
          setNewItem({
            title: '',
            description: '',
            start_time: '',
            end_time: '',
            location: '',
            is_all_day: false,
          });
          setStartDate(new Date());
          setEndDate(new Date());
          
        }}
      >
        <KeyboardAvoidingView 
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Agenda Item</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.inputLabel}>Title *</Text>
              <TextInput
                style={styles.textInput}
                value={newItem.title}
                onChangeText={(text) => setNewItem(prev => ({ ...prev, title: text }))}
                placeholder="Enter agenda item title"
                maxLength={100}
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={newItem.description}
                onChangeText={(text) => setNewItem(prev => ({ ...prev, description: text }))}
                placeholder="Enter description (optional)"
                maxLength={500}
                multiline
                numberOfLines={3}
              />

              <Text style={styles.inputLabel}>Start Time *</Text>
              <DateTimePicker
                  value={startDate}
                  mode="datetime"
                  display="default"
                  onChange={handleStartDateChange}
                />

              <Text style={styles.inputLabel}>End Time</Text>
              <DateTimePicker
                  value={endDate}
                  mode="datetime"
                  display="default"
                  onChange={handleEndDateChange}
                />

              <Text style={styles.inputLabel}>Location</Text>
              <TextInput
                style={styles.textInput}
                value={newItem.location}
                onChangeText={(text) => setNewItem(prev => ({ ...prev, location: text }))}
                placeholder="Enter location (optional)"
                maxLength={200}
              />
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.addButton]}
                onPress={handleAddItem}
              >
                <Text style={styles.addButtonText}>Add Item</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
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
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666666',
  },
  listContainer: {
    padding: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyState: {
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1D1D1F',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    lineHeight: 22,
  },
  agendaItem: {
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
  agendaItemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  timeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeText: {
    fontSize: 14,
    color: '#007AFF',
    fontWeight: '500',
    marginLeft: 4,
  },
  deleteButton: {
    padding: 4,
  },
  agendaTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 4,
  },
  agendaDescription: {
    fontSize: 14,
    color: '#666666',
    lineHeight: 20,
    marginBottom: 8,
  },
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  locationText: {
    fontSize: 14,
    color: '#8E8E93',
    marginLeft: 4,
  },
  allDayContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  allDayText: {
    fontSize: 12,
    color: '#34C759',
    fontWeight: '500',
    marginLeft: 4,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
  },
  modalBody: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1D1D1F',
    marginBottom: 8,
    marginTop: 16,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#FFFFFF',
  },
  datePickerButton: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    marginBottom: 8,
  },
  datePickerText: {
    fontSize: 16,
    color: '#1D1D1F',
    flex: 1,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 8,
  },
  cancelButton: {
    backgroundColor: '#F2F2F7',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#666666',
  },
  addButton: {
    backgroundColor: '#007AFF',
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  // Day section styles
  daySection: {
    marginBottom: 24,
  },
  dayHeader: {
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
    marginBottom: 12,
  },
  dayTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 2,
  },
  dayDate: {
    fontSize: 14,
    color: '#8E8E93',
    fontWeight: '500',
  },
});

export default EventAgendaScreen;
