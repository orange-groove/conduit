import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../services/api';
import { useMessages } from '../../hooks/useMessages';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Conversation {
  id: string;
  type: 'event' | 'direct';
  name: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
  eventId?: string;
  recipientId?: string;
  recipientName?: string;
}

const MessagesScreen: React.FC = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const navigation = useNavigation();
  const { user } = useAuth();
  
  // Use the new message hook
  const { eventMessages, directMessages, isConnected } = useMessages(user?.id);

  useEffect(() => {
    loadConversations();
  }, [user]);

  // Update conversations when messages change
  useEffect(() => {
    if (user) {
      updateConversationsFromMessages();
    }
  }, [eventMessages, directMessages, user]);

  const loadConversations = async () => {
    try {
      setIsLoading(true);
      
      // Get user's events for group conversations
      const events = await apiClient.getEvents();
      
      // Get recent direct messages (this would need a backend endpoint)
      // For now, we'll create mock conversations based on events
      const eventConversations: Conversation[] = events.map(event => ({
        id: `event-${event.id}`,
        type: 'event' as const,
        name: event.title,
        lastMessage: `Group chat for ${event.title}`,
        lastMessageTime: event.updated_at,
        unreadCount: 0,
        eventId: event.id,
      }));

      setConversations(eventConversations);
    } catch (error) {
      console.error('Error loading conversations:', error);
      Alert.alert('Error', 'Failed to load conversations');
    } finally {
      setIsLoading(false);
    }
  };

  const updateConversationsFromMessages = () => {
    console.log('🔄 MessagesScreen: Updating conversations from real-time messages');
    
    setConversations(prev => {
      const updated = [...prev];
      
      // Update event conversations with real-time messages
      eventMessages.forEach((messages, eventId) => {
        const conversationIndex = updated.findIndex(c => c.eventId === eventId);
        if (conversationIndex !== -1 && messages.length > 0) {
          const lastMessage = messages[messages.length - 1];
          updated[conversationIndex] = {
            ...updated[conversationIndex],
            lastMessage: lastMessage.content,
            lastMessageTime: lastMessage.created_at,
            unreadCount: 0, // TODO: Implement proper unread count
          };
        }
      });
      
      // Update direct message conversations
      directMessages.forEach((messages, recipientId) => {
        const conversationIndex = updated.findIndex(c => c.recipientId === recipientId);
        if (conversationIndex !== -1 && messages.length > 0) {
          const lastMessage = messages[messages.length - 1];
          updated[conversationIndex] = {
            ...updated[conversationIndex],
            lastMessage: lastMessage.content,
            lastMessageTime: lastMessage.created_at,
            unreadCount: 0, // TODO: Implement proper unread count
          };
        }
      });
      
      return updated;
    });
  };

  const handleConversationPress = (conversation: Conversation) => {
    if (conversation.type === 'event') {
      navigation.navigate('GroupChat', { eventId: conversation.eventId! });
    } else {
      navigation.navigate('Chat', { recipientId: conversation.recipientId! });
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = (now.getTime() - date.getTime()) / (1000 * 60 * 60);
    
    if (diffInHours < 24) {
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
    }
  };

  const renderConversation = ({ item }: { item: Conversation }) => (
    <TouchableOpacity 
      style={styles.conversationItem} 
      onPress={() => handleConversationPress(item)}
    >
      <View style={styles.conversationIcon}>
        <Ionicons 
          name={item.type === 'event' ? 'people' : 'person'} 
          size={24} 
          color="#007AFF" 
        />
      </View>
      
      <View style={styles.conversationContent}>
        <View style={styles.conversationHeader}>
          <Text style={styles.conversationName}>{item.name}</Text>
          {item.lastMessageTime && (
            <Text style={styles.conversationTime}>
              {formatTime(item.lastMessageTime)}
            </Text>
          )}
        </View>
        
        <View style={styles.conversationFooter}>
          <Text style={styles.lastMessage} numberOfLines={1}>
            {item.lastMessage || 'No messages yet'}
          </Text>
          {item.unreadCount > 0 && (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>{item.unreadCount}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );

  if (isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#F5F5F5' }} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading conversations...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F5F5F5' }} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
          {!isConnected && (
            <View style={styles.connectionStatus}>
              <Text style={styles.connectionText}>Connecting...</Text>
            </View>
          )}
        </View>
        
        {conversations.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="chatbubbles-outline" size={64} color="#8E8E93" />
            <Text style={styles.emptyTitle}>No Conversations Yet</Text>
            <Text style={styles.emptyDescription}>
              Start a conversation by joining an event or messaging someone directly
            </Text>
          </View>
        ) : (
          <FlatList
            data={conversations}
            renderItem={renderConversation}
            keyExtractor={(item) => item.id}
            style={styles.conversationsList}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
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
    paddingTop: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1D1D1F',
  },
  connectionStatus: {
    backgroundColor: '#FFF3CD',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connectionText: {
    fontSize: 12,
    color: '#856404',
    fontWeight: '500',
  },
  conversationsList: {
    flex: 1,
  },
  conversationItem: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
    flexDirection: 'row',
    alignItems: 'center',
  },
  conversationIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F0F8FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  conversationContent: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  conversationName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    flex: 1,
  },
  conversationTime: {
    fontSize: 12,
    color: '#8E8E93',
  },
  conversationFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lastMessage: {
    fontSize: 14,
    color: '#666666',
    flex: 1,
    marginRight: 8,
  },
  unreadBadge: {
    backgroundColor: '#007AFF',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1D1D1F',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
    lineHeight: 22,
  },
});

export default MessagesScreen;
