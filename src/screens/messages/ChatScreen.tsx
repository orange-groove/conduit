import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { Message } from '../../types';
import { apiClient } from '../../services/api';
import { webSocketService } from '../../services/websocket';
import { useAuth } from '../../contexts/AuthContext';
import { SafeAreaView } from 'react-native-safe-area-context';

type ChatScreenRouteProp = RouteProp<RootStackParamList, 'Chat'>;

interface MessageBubbleProps {
  message: Message;
  isOwnMessage: boolean;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message, isOwnMessage }) => {
  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <View style={[styles.messageContainer, isOwnMessage ? styles.ownMessage : styles.otherMessage]}>
      {!isOwnMessage && message.sender && (
        <Text style={styles.senderName}>{message.sender.full_name}</Text>
      )}
      <View style={[styles.messageBubble, isOwnMessage ? styles.ownBubble : styles.otherBubble]}>
        <Text style={[styles.messageText, isOwnMessage ? styles.ownText : styles.otherText]}>
          {message.content}
        </Text>
      </View>
      <Text style={[styles.timestamp, isOwnMessage ? styles.ownTimestamp : styles.otherTimestamp]}>
        {formatTime(message.created_at)}
      </Text>
    </View>
  );
};

const ChatScreen: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isConnected, setIsConnected] = useState(false);
  const [recipientName, setRecipientName] = useState<string>('');
  const [connectionTimeout, setConnectionTimeout] = useState(false);
  
  const route = useRoute<ChatScreenRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const flatListRef = useRef<FlatList>(null);
  
  const { eventId, recipientId } = route.params || {};

  const scrollToEnd = () => {
    requestAnimationFrame(() => flatListRef.current?.scrollToEnd({ animated: true }));
  };

  useEffect(() => {
    loadMessages();
    loadRecipientInfo();
    
    if (user) {
      console.log('🔌 ChatScreen: Attempting WebSocket connection for user:', user.id);
      
      // Connect to WebSocket
      webSocketService.connect(user.id);
      
      // Set up message handler
      const unsubscribeMessage = webSocketService.onMessage((message) => {
        console.log('📨 ChatScreen: Received WebSocket message:', message);
        console.log('📨 ChatScreen: Current params - eventId:', eventId, 'recipientId:', recipientId);
        console.log('📨 ChatScreen: Message details - event_id:', message.event_id, 'recipient_id:', message.recipient_id, 'sender_id:', message.sender_id);
        
        // Only add messages for this conversation
        const isEventMessage = eventId && message.event_id === eventId;
        const isDirectMessage = recipientId && (
          (message.sender_id === recipientId && message.recipient_id === user?.id) ||
          (message.sender_id === user?.id && message.recipient_id === recipientId)
        );
        
        console.log('📨 ChatScreen: Message match - isEventMessage:', isEventMessage, 'isDirectMessage:', isDirectMessage);
        
        if (isEventMessage || isDirectMessage) {
          console.log('📨 ChatScreen: Adding message to conversation');
          setMessages(prev => {
            // Replace optimistic temp message if it matches (same sender and content)
            const tempIndex = prev.findIndex(m => m.id.startsWith('temp-') && m.content === message.content && m.sender_id === message.sender_id);
            if (tempIndex !== -1) {
              const next = [...prev];
              next[tempIndex] = message;
              return next;
            }
            // Dedupe by id
            if (prev.some(m => m.id === message.id)) return prev;
            return [...prev, message];
          });
          scrollToEnd();
        } else {
          console.log('📨 ChatScreen: Message not for this conversation, ignoring');
        }
      });

      // Set up connection handler
      const unsubscribeConnection = webSocketService.onConnection((connected) => {
        console.log('🔌 ChatScreen: WebSocket connection status changed:', connected);
        setIsConnected(connected);
        if (connected) {
          setConnectionTimeout(false);
        }
      });

      // Set a timeout to show fallback message if connection takes too long
      const timeoutId = setTimeout(() => {
        if (!isConnected) {
          console.log('⏰ ChatScreen: WebSocket connection timeout');
          setConnectionTimeout(true);
        }
      }, 5000); // 5 second timeout

      return () => {
        clearTimeout(timeoutId);
        unsubscribeMessage();
        unsubscribeConnection();
      };
    }
  }, [eventId, recipientId, user]);

  useEffect(() => {
    // Set navigation title
    if (eventId) {
      navigation.setOptions({ title: 'Event Chat' });
    } else if (recipientId) {
      navigation.setOptions({ title: recipientName || 'Direct Message' });
    }
  }, [eventId, recipientId, recipientName, navigation]);

  const loadRecipientInfo = async () => {
    if (!recipientId) return;
    
    try {
      const recipient = await apiClient.getUserById(recipientId);
      setRecipientName(recipient.full_name || 'Unknown User');
    } catch (error) {
      console.error('Error loading recipient info:', error);
      setRecipientName('Unknown User');
    }
  };

  const loadMessages = async () => {
    try {
      let messagesData: Message[];
      
      if (eventId) {
        messagesData = await apiClient.getEventMessages(eventId);
      } else if (recipientId) {
        messagesData = await apiClient.getDirectMessages(recipientId);
      } else {
        Alert.alert('Error', 'Invalid chat configuration');
        navigation.goBack();
        return;
      }
      
      setMessages(messagesData);
      scrollToEnd();
    } catch (error) {
      Alert.alert('Error', 'Failed to load messages');
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !user) return;

    const messageContent = newMessage.trim();
    setNewMessage('');

    // Optimistic message
    const tempId = `temp-${Date.now()}`;
    const optimistic: Message = {
      id: tempId,
      content: messageContent,
      message_type: 'text',
      created_at: new Date().toISOString(),
      sender_id: user.id,
      recipient_id: recipientId,
      event_id: eventId,
      sender: { id: user.id, full_name: user.full_name, avatar_url: user.avatar_url } as any,
    } as Message;
    setMessages(prev => [...prev, optimistic]);
    scrollToEnd();

    try {
      // Send via WebSocket if connected, otherwise use HTTP
      if (webSocketService.isConnected()) {
        if (eventId) {
          console.log('📤 ChatScreen: Sending event message via WebSocket');
          webSocketService.sendEventMessage(eventId, messageContent);
        } else if (recipientId) {
          console.log('📤 ChatScreen: Sending direct message via WebSocket');
          webSocketService.sendDirectMessage(recipientId, messageContent);
        }
      } else {
        const message = await apiClient.sendMessage({
          content: messageContent,
          message_type: 'text',
          event_id: eventId,
          recipient_id: recipientId,
        });
        // Replace optimistic temp with server message
        setMessages(prev => {
          const idx = prev.findIndex(m => m.id === tempId);
          if (idx === -1) return [...prev, message];
          const next = [...prev];
          next[idx] = message;
          return next;
        });
        scrollToEnd();
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to send message');
      // Remove temp if present and restore text
      setMessages(prev => prev.filter(m => m.id !== tempId));
      setNewMessage(messageContent);
    }
  };

  const renderMessage = ({ item }: { item: Message }) => {
    const isOwnMessage = user?.id === item.sender_id;
    return <MessageBubble message={item} isOwnMessage={isOwnMessage} />;
  };

  const renderConnectionStatus = () => {
    if (!isConnected) {
      return (
        <View style={styles.connectionStatus}>
          <Text style={styles.connectionText}>Connecting...</Text>
        </View>
      );
    }
    return null;
  };

  if (isLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#F2F2F7' }} edges={['top']}>
        <View style={styles.loadingContainer}>
          <Text>Loading messages...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#F2F2F7' }} edges={['top']}>
      <KeyboardAvoidingView 
        style={styles.container} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
      {renderConnectionStatus()}
      
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        style={styles.messagesList}
        contentContainerStyle={styles.messagesContent}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd()}
        onLayout={() => flatListRef.current?.scrollToEnd()}
      />

      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Type a message..."
          multiline
          maxLength={500}
        />
        <TouchableOpacity
          style={[styles.sendButton, !newMessage.trim() && styles.sendButtonDisabled]}
          onPress={sendMessage}
          disabled={!newMessage.trim()}
        >
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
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
  connectionStatus: {
    backgroundColor: '#FF9500',
    padding: 8,
    alignItems: 'center',
  },
  connectionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '500',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
  },
  messageContainer: {
    marginBottom: 16,
    maxWidth: '80%',
  },
  ownMessage: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  otherMessage: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  senderName: {
    fontSize: 12,
    color: '#666666',
    marginBottom: 4,
    marginLeft: 12,
  },
  messageBubble: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    maxWidth: '100%',
  },
  ownBubble: {
    backgroundColor: '#007AFF',
  },
  otherBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
  },
  messageText: {
    fontSize: 16,
    lineHeight: 20,
  },
  ownText: {
    color: '#FFFFFF',
  },
  otherText: {
    color: '#1D1D1F',
  },
  timestamp: {
    fontSize: 10,
    marginTop: 4,
  },
  ownTimestamp: {
    color: '#666666',
    textAlign: 'right',
  },
  otherTimestamp: {
    color: '#666666',
    textAlign: 'left',
    marginLeft: 12,
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
    alignItems: 'flex-end',
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    maxHeight: 100,
    marginRight: 12,
  },
  sendButton: {
    backgroundColor: '#007AFF',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: '#B0B0B0',
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default ChatScreen;