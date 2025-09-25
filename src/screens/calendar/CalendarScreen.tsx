import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AgendaItem, Event } from '../../types';
import { apiClient } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';

interface DayAgenda {
  date: string;
  items: AgendaItem[];
}

const CalendarScreen: React.FC = () => {
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [weeklyAgenda, setWeeklyAgenda] = useState<DayAgenda[]>([]);
  
  // Create agenda item form state
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemDescription, setNewItemDescription] = useState('');
  const [newItemStartTime, setNewItemStartTime] = useState(new Date());
  const [newItemEndTime, setNewItemEndTime] = useState(new Date(Date.now() + 60 * 60 * 1000));
  const [newItemLocation, setNewItemLocation] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [isAllDay, setIsAllDay] = useState(false);
  const [showStartTimePicker, setShowStartTimePicker] = useState(false);
  const [showEndTimePicker, setShowEndTimePicker] = useState(false);

  const { user } = useAuth();

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    organizeWeeklyAgenda();
  }, [agendaItems, selectedDate]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      
      // Load events and agenda items
      const [eventsData, calendarData] = await Promise.all([
        apiClient.getEvents(),
        loadCalendarData(),
      ]);
      
      setEvents(eventsData);
      setAgendaItems(calendarData);
    } catch (error) {
      Alert.alert('Error', 'Failed to load calendar data');
    } finally {
      setIsLoading(false);
    }
  };

  const loadCalendarData = async () => {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7); // One week ago
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30); // One month ahead

    try {
      return await apiClient.getUserCalendar(
        startDate.toISOString().split('T')[0],
        endDate.toISOString().split('T')[0]
      );
    } catch (error) {
      console.error('Error loading calendar data:', error);
      return [];
    }
  };

  const organizeWeeklyAgenda = () => {
    const startOfWeek = new Date(selectedDate);
    startOfWeek.setDate(selectedDate.getDate() - selectedDate.getDay()); // Start from Sunday

    const weekDays: DayAgenda[] = [];
    
    for (let i = 0; i < 7; i++) {
      const currentDate = new Date(startOfWeek);
      currentDate.setDate(startOfWeek.getDate() + i);
      
      const dateString = currentDate.toISOString().split('T')[0];
      const dayItems = agendaItems.filter(item => 
        item.start_time.split('T')[0] === dateString
      );

      weekDays.push({
        date: dateString,
        items: dayItems.sort((a, b) => 
          new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
        ),
      });
    }

    setWeeklyAgenda(weekDays);
  };

  const handleCreateAgendaItem = async () => {
    if (!newItemTitle.trim() || !selectedEventId) {
      Alert.alert('Error', 'Please fill in the title and select an event');
      return;
    }

    try {
      const newItem = await apiClient.createAgendaItem({
        event_id: selectedEventId,
        title: newItemTitle.trim(),
        description: newItemDescription.trim() || undefined,
        start_time: newItemStartTime.toISOString(),
        end_time: isAllDay ? undefined : newItemEndTime.toISOString(),
        location: newItemLocation.trim() || undefined,
        is_all_day: isAllDay,
      });

      setAgendaItems(prev => [...prev, newItem]);
      resetCreateForm();
      setShowCreateModal(false);
      Alert.alert('Success', 'Agenda item created successfully!');
    } catch (error) {
      Alert.alert('Error', 'Failed to create agenda item');
    }
  };

  const resetCreateForm = () => {
    setNewItemTitle('');
    setNewItemDescription('');
    setNewItemLocation('');
    setSelectedEventId('');
    setIsAllDay(false);
    setNewItemStartTime(new Date());
    setNewItemEndTime(new Date(Date.now() + 60 * 60 * 1000));
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const isToday = (dateString: string) => {
    const today = new Date().toISOString().split('T')[0];
    return dateString === today;
  };

  const navigateWeek = (direction: 'prev' | 'next') => {
    const newDate = new Date(selectedDate);
    newDate.setDate(selectedDate.getDate() + (direction === 'next' ? 7 : -7));
    setSelectedDate(newDate);
  };

  const renderAgendaItem = (item: AgendaItem) => (
    <View key={item.id} style={styles.agendaItem}>
      <Text style={styles.agendaTitle}>{item.title}</Text>
      {item.description && (
        <Text style={styles.agendaDescription}>{item.description}</Text>
      )}
      <View style={styles.agendaDetails}>
        {!item.is_all_day && (
          <Text style={styles.agendaTime}>
            {formatTime(item.start_time)}
            {item.end_time && ` - ${formatTime(item.end_time)}`}
          </Text>
        )}
        {item.is_all_day && (
          <Text style={styles.agendaTime}>All day</Text>
        )}
        {item.location && (
          <Text style={styles.agendaLocation}>{item.location}</Text>
        )}
      </View>
    </View>
  );

  const renderDay = (dayAgenda: DayAgenda) => (
    <View key={dayAgenda.date} style={styles.dayContainer}>
      <View style={[styles.dayHeader, isToday(dayAgenda.date) && styles.todayHeader]}>
        <Text style={[styles.dayText, isToday(dayAgenda.date) && styles.todayText]}>
          {formatDate(dayAgenda.date)}
        </Text>
      </View>
      
      <View style={styles.dayContent}>
        {dayAgenda.items.length > 0 ? (
          dayAgenda.items.map(renderAgendaItem)
        ) : (
          <Text style={styles.noItemsText}>No items</Text>
        )}
      </View>
    </View>
  );

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text>Loading calendar...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigateWeek('prev')}>
          <Text style={styles.navButton}>‹</Text>
        </TouchableOpacity>
        
        <Text style={styles.headerTitle}>
          Week of {formatDate(weeklyAgenda[0]?.date || '')}
        </Text>
        
        <TouchableOpacity onPress={() => navigateWeek('next')}>
          <Text style={styles.navButton}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.addButton}
          onPress={() => setShowCreateModal(true)}
        >
          <Text style={styles.addButtonText}>+</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content}>
        {weeklyAgenda.map(renderDay)}
      </ScrollView>

      {/* Create Agenda Item Modal */}
      <Modal
        visible={showCreateModal}
        animationType="slide"
        presentationStyle="pageSheet"
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowCreateModal(false)}>
              <Text style={styles.modalCancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.modalTitle}>New Agenda Item</Text>
            <TouchableOpacity onPress={handleCreateAgendaItem}>
              <Text style={styles.modalSave}>Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent}>
            {/* Event Selection */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Event *</Text>
              <ScrollView horizontal style={styles.eventSelector}>
                {events.map(event => (
                  <TouchableOpacity
                    key={event.id}
                    style={[
                      styles.eventChip,
                      selectedEventId === event.id && styles.eventChipSelected
                    ]}
                    onPress={() => setSelectedEventId(event.id)}
                  >
                    <Text style={[
                      styles.eventChipText,
                      selectedEventId === event.id && styles.eventChipTextSelected
                    ]}>
                      {event.title}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {/* Title */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Title *</Text>
              <TextInput
                style={styles.input}
                value={newItemTitle}
                onChangeText={setNewItemTitle}
                placeholder="Enter agenda item title"
              />
            </View>

            {/* Description */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={newItemDescription}
                onChangeText={setNewItemDescription}
                placeholder="Enter description"
                multiline
                numberOfLines={3}
              />
            </View>

            {/* Location */}
            <View style={styles.inputContainer}>
              <Text style={styles.label}>Location</Text>
              <TextInput
                style={styles.input}
                value={newItemLocation}
                onChangeText={setNewItemLocation}
                placeholder="Enter location"
              />
            </View>

            {/* All Day Toggle */}
            <View style={styles.switchContainer}>
              <Text style={styles.label}>All Day</Text>
              <TouchableOpacity
                style={[styles.toggle, isAllDay && styles.toggleActive]}
                onPress={() => setIsAllDay(!isAllDay)}
              >
                <Text style={styles.toggleText}>
                  {isAllDay ? 'Yes' : 'No'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Time Pickers */}
            {!isAllDay && (
              <>
                <View style={styles.inputContainer}>
                  <Text style={styles.label}>Start Time</Text>
                  <TouchableOpacity
                    style={styles.dateButton}
                    onPress={() => setShowStartTimePicker(true)}
                  >
                    <Text style={styles.dateText}>
                      {newItemStartTime.toLocaleString()}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.inputContainer}>
                  <Text style={styles.label}>End Time</Text>
                  <TouchableOpacity
                    style={styles.dateButton}
                    onPress={() => setShowEndTimePicker(true)}
                  >
                    <Text style={styles.dateText}>
                      {newItemEndTime.toLocaleString()}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ScrollView>

          {/* Date Time Pickers */}
          {showStartTimePicker && (
            <DateTimePicker
              value={newItemStartTime}
              mode="datetime"
              display="default"
              onChange={(event, selectedDate) => {
                setShowStartTimePicker(false);
                if (selectedDate) {
                  setNewItemStartTime(selectedDate);
                  if (selectedDate >= newItemEndTime) {
                    setNewItemEndTime(new Date(selectedDate.getTime() + 60 * 60 * 1000));
                  }
                }
              }}
            />
          )}

          {showEndTimePicker && (
            <DateTimePicker
              value={newItemEndTime}
              mode="datetime"
              display="default"
              minimumDate={newItemStartTime}
              onChange={(event, selectedDate) => {
                setShowEndTimePicker(false);
                if (selectedDate) {
                  setNewItemEndTime(selectedDate);
                }
              }}
            />
          )}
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
    flex: 1,
    textAlign: 'center',
  },
  navButton: {
    fontSize: 24,
    color: '#007AFF',
    paddingHorizontal: 16,
  },
  addButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonText: {
    fontSize: 20,
    color: '#FFFFFF',
    fontWeight: '300',
  },
  content: {
    flex: 1,
  },
  dayContainer: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginVertical: 6,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dayHeader: {
    backgroundColor: '#F8F9FA',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  todayHeader: {
    backgroundColor: '#007AFF',
  },
  dayText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    textAlign: 'center',
  },
  todayText: {
    color: '#FFFFFF',
  },
  dayContent: {
    padding: 12,
  },
  noItemsText: {
    fontSize: 14,
    color: '#8E8E93',
    textAlign: 'center',
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  agendaItem: {
    backgroundColor: '#F8F9FA',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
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
    marginBottom: 6,
  },
  agendaDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  agendaTime: {
    fontSize: 12,
    color: '#007AFF',
    fontWeight: '500',
  },
  agendaLocation: {
    fontSize: 12,
    color: '#8E8E93',
  },
  // Modal styles
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
  },
  modalCancel: {
    fontSize: 16,
    color: '#8E8E93',
  },
  modalSave: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    backgroundColor: '#F9F9F9',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  eventSelector: {
    flexDirection: 'row',
  },
  eventChip: {
    backgroundColor: '#F0F0F0',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
  },
  eventChipSelected: {
    backgroundColor: '#007AFF',
  },
  eventChipText: {
    fontSize: 14,
    color: '#1D1D1F',
  },
  eventChipTextSelected: {
    color: '#FFFFFF',
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  toggle: {
    backgroundColor: '#F0F0F0',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  toggleActive: {
    backgroundColor: '#007AFF',
  },
  toggleText: {
    fontSize: 14,
    color: '#1D1D1F',
  },
  dateButton: {
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 12,
    padding: 16,
    backgroundColor: '#F9F9F9',
  },
  dateText: {
    fontSize: 16,
    color: '#1D1D1F',
  },
});

export default CalendarScreen;
