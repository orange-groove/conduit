import { useState, useEffect, useCallback } from 'react';
import { webSocketService } from '../services/websocket';
import { Message } from '../types';

interface MessageService {
  eventMessages: Map<string, Message[]>;
  directMessages: Map<string, Message[]>;
  sendEventMessage: (eventId: string, content: string) => void;
  sendDirectMessage: (recipientId: string, content: string) => void;
  isConnected: boolean;
}

export function useMessages(userId: string | undefined): MessageService {
  const [eventMessages, setEventMessages] = useState<Map<string, Message[]>>(new Map());
  const [directMessages, setDirectMessages] = useState<Map<string, Message[]>>(new Map());
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!userId) return;

    console.log('🔌 useMessages: Connecting to WebSocket for user:', userId);
    webSocketService.connect(userId);

    // Set up connection handler
    const unsubscribeConnection = webSocketService.onConnection((connected) => {
      console.log('🔌 useMessages: WebSocket connection status:', connected);
      setIsConnected(connected);
    });

    // Set up message handler for real-time updates
    const unsubscribeMessage = webSocketService.onMessage((message) => {
      console.log('📨 useMessages: Received message:', message);
      
      if (message.event_id) {
        // Event message - update event chat
        console.log('📨 useMessages: Adding event message for event:', message.event_id);
        setEventMessages(prev => {
          const newMap = new Map(prev);
          const messages = newMap.get(message.event_id) || [];
          // Check for duplicates
          if (!messages.some(m => m.id === message.id)) {
            newMap.set(message.event_id, [...messages, message]);
          }
          return newMap;
        });
      } else if (message.recipient_id) {
        // Direct message - update direct chat
        console.log('📨 useMessages: Adding direct message for recipient:', message.recipient_id);
        setDirectMessages(prev => {
          const newMap = new Map(prev);
          const messages = newMap.get(message.recipient_id) || [];
          // Check for duplicates
          if (!messages.some(m => m.id === message.id)) {
            newMap.set(message.recipient_id, [...messages, message]);
          }
          return newMap;
        });
      }
    });

    return () => {
      unsubscribeConnection();
      unsubscribeMessage();
    };
  }, [userId]);

  // Send event message
  const sendEventMessage = useCallback((eventId: string, content: string) => {
    console.log('📤 useMessages: Sending event message:', { eventId, content });
    webSocketService.sendEventMessage(eventId, content);
  }, []);

  // Send direct message
  const sendDirectMessage = useCallback((recipientId: string, content: string) => {
    console.log('📤 useMessages: Sending direct message:', { recipientId, content });
    webSocketService.sendDirectMessage(recipientId, content);
  }, []);

  return {
    eventMessages,
    directMessages,
    sendEventMessage,
    sendDirectMessage,
    isConnected
  };
}
