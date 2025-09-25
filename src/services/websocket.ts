import { WebSocketMessage, Message, User, UserLocation } from '../types';
import { apiClient } from './api';

export class WebSocketService {
  private ws: WebSocket | null = null;
  private messageHandlers: Set<(message: Message) => void> = new Set();
  private connectionHandlers: Set<(connected: boolean) => void> = new Set();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private pingInterval: NodeJS.Timeout | null = null;

  connect(userId: string) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      console.log('🔌 WebSocket already connected');
      return;
    }

    const token = apiClient.getAuthToken();
    if (!token) {
      console.error('❌ No auth token available for WebSocket connection');
      this.notifyConnectionHandlers(false);
      return;
    }

    try {
      const wsUrl = apiClient.getWebSocketUrl(`/messages/ws/${userId}?token=${token}`);
      console.log('🔌 WebSocket URL:', wsUrl);
      console.log('🔌 WebSocket connecting...');
      
      this.ws = new WebSocket(wsUrl);

      // Set connection timeout
      const connectionTimeout = setTimeout(() => {
        if (this.ws?.readyState !== WebSocket.OPEN) {
          console.error('⏰ WebSocket connection timeout');
          this.ws?.close();
          this.notifyConnectionHandlers(false);
        }
      }, 10000); // 10 second timeout

      this.ws.onopen = () => {
        console.log('✅ WebSocket connected successfully');
        clearTimeout(connectionTimeout);
        this.reconnectAttempts = 0;
        this.notifyConnectionHandlers(true);
        this.startPing();
      };

      this.ws.onmessage = (event) => {
        try {
          const data: WebSocketMessage = JSON.parse(event.data);
          this.handleMessage(data);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('🔌 WebSocket disconnected:', event.code, event.reason);
        clearTimeout(connectionTimeout);
        this.notifyConnectionHandlers(false);
        this.stopPing();
        this.attemptReconnect(userId);
      };

      this.ws.onerror = (error) => {
        console.error('❌ WebSocket error:', error);
        console.error('❌ WebSocket readyState:', this.ws?.readyState);
        console.error('❌ WebSocket URL:', wsUrl);
        clearTimeout(connectionTimeout);
        this.notifyConnectionHandlers(false);
      };
    } catch (error) {
      console.error('❌ Error creating WebSocket connection:', error);
      this.notifyConnectionHandlers(false);
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    
    this.stopPing();
    this.reconnectAttempts = 0;
  }

  sendMessage(content: string, eventId?: string, recipientId?: string, messageType: 'text' | 'image' | 'location' | 'system' = 'text') {
    if (this.ws?.readyState === WebSocket.OPEN) {
      const message: WebSocketMessage = {
        type: 'send_message',
        content,
        message_type: messageType,
        event_id: eventId,
        recipient_id: recipientId,
      };
      this.ws.send(JSON.stringify(message));
    } else {
      console.error('WebSocket not connected');
    }
  }

  onMessage(handler: (message: Message) => void) {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }

  onConnection(handler: (connected: boolean) => void) {
    this.connectionHandlers.add(handler);
    return () => this.connectionHandlers.delete(handler);
  }

  private handleMessage(data: WebSocketMessage) {
    switch (data.type) {
      case 'new_message':
        if (data.message) {
          this.notifyMessageHandlers(data.message);
        }
        break;
      case 'user_joined':
      case 'user_left':
        // Handle user presence updates
        console.log(`User ${data.type}:`, data.user);
        break;
      case 'location_update':
        // Handle location updates
        console.log('Location update:', data.location);
        break;
      default:
        console.log('Unhandled message type:', data.type);
    }
  }

  private notifyMessageHandlers(message: Message) {
    this.messageHandlers.forEach(handler => {
      try {
        handler(message);
      } catch (error) {
        console.error('Error in message handler:', error);
      }
    });
  }

  private notifyConnectionHandlers(connected: boolean) {
    this.connectionHandlers.forEach(handler => {
      try {
        handler(connected);
      } catch (error) {
        console.error('Error in connection handler:', error);
      }
    });
  }

  private attemptReconnect(userId: string) {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('Max reconnection attempts reached');
      return;
    }

    const delay = Math.pow(2, this.reconnectAttempts) * 1000; // Exponential backoff
    this.reconnectAttempts++;

    console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`);
    
    this.reconnectTimeout = setTimeout(() => {
      this.connect(userId);
    }, delay);
  }

  private startPing() {
    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 30000); // Ping every 30 seconds
  }

  private stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

export const webSocketService = new WebSocketService();
