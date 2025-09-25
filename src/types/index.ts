export interface User {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string;
  phone_number?: string;
  role: 'admin' | 'user';
  is_active: boolean;
  last_seen?: string;
  created_at: string;
  updated_at?: string;
}

export interface Event {
  id: string;
  creator_id: string;
  title: string;
  description?: string;
  start_date: string;
  end_date?: string;
  location?: string;
  location_coords?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
  };
  is_private: boolean;
  status: 'active' | 'completed' | 'cancelled';
  participant_count: number;
  created_at: string;
  updated_at?: string;
}

export interface Message {
  id: string;
  sender_id: string;
  content: string;
  message_type: 'text' | 'image' | 'location' | 'system';
  event_id?: string;
  recipient_id?: string;
  metadata?: Record<string, any>;
  is_read: boolean;
  created_at: string;
  sender?: User;
}

export interface UserLocation {
  id: string;
  user_id: string;
  event_id?: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  timestamp: string;
}

export interface AgendaItem {
  id: string;
  event_id: string;
  creator_id: string;
  title: string;
  description?: string;
  start_time: string;
  end_time?: string;
  location?: string;
  is_all_day: boolean;
  created_at: string;
  updated_at?: string;
}

export interface EventInvitation {
  id: string;
  event_id: string;
  inviter_id: string;
  invitee_id: string;
  message?: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  responded_at?: string;
  inviter?: User;
  invitee?: User;
  event?: Event;
}

export interface EventParticipants {
  participants: User[];
  invitations: EventInvitation[];
}

// Combined user + location for map endpoint
export interface EventUserLocation {
  user: User;
  location: UserLocation;
}

// API Request/Response types for invitations
export interface CreateInvitationRequest {
  event_id: string;
  invitee_id: string;
  message?: string;
}

export interface RespondToInvitationRequest {
  invitation_id: string;
  response: 'accepted' | 'declined';
}

export interface VideoCall {
  id: string;
  creator_id: string;
  event_id?: string;
  participants: string[];
  is_group_call: boolean;
  is_active: boolean;
  started_at: string;
  ended_at?: string;
}

export interface AuthTokens {
  access_token: string;
  refresh_token?: string;
  token_type: string;
  expires_in?: number;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
  phone_number?: string;
}

export interface CreateEventRequest {
  title: string;
  description?: string;
  start_date: string;
  end_date?: string;
  location?: string;
  location_coords?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
  };
  is_private: boolean;
}

export interface SendMessageRequest {
  content: string;
  message_type: 'text' | 'image' | 'location' | 'system';
  event_id?: string;
  recipient_id?: string;
  metadata?: Record<string, any>;
}

export interface LocationUpdateRequest {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
  event_id?: string;
}

export interface CreateAgendaItemRequest {
  event_id: string;
  title: string;
  description?: string;
  start_time: string;
  end_time?: string;
  location?: string;
  is_all_day: boolean;
}

export interface WebSocketMessage {
  type: 'send_message' | 'new_message' | 'user_joined' | 'user_left' | 'typing' | 'location_update';
  content?: string;
  message_type?: 'text' | 'image' | 'location' | 'system';
  event_id?: string;
  recipient_id?: string;
  metadata?: Record<string, any>;
  message?: Message;
  user?: User;
  location?: UserLocation;
}

export interface VideoCallSignaling {
  type: 'offer' | 'answer' | 'ice_candidate' | 'join' | 'leave';
  offer?: RTCSessionDescription;
  answer?: RTCSessionDescription;
  candidate?: RTCIceCandidate;
  target_user?: string;
  call_id?: string;
}

// Event Pin Types
export interface EventPin {
  id: string;
  event_id: string;
  title: string;
  description?: string;
  pin_type: 'location' | 'meeting_point' | 'landmark' | 'custom';
  color: string;
  icon: string;
  latitude: number;
  longitude: number;
  creator_id: string;
  created_at: string;
  updated_at: string;
}

export interface CreatePinRequest {
  event_id: string;
  title: string;
  description?: string;
  pin_type: 'location' | 'meeting_point' | 'landmark' | 'custom';
  color?: string;
  icon?: string;
  latitude: number;
  longitude: number;
}

export interface UpdatePinRequest {
  title?: string;
  description?: string;
  pin_type?: 'location' | 'meeting_point' | 'landmark' | 'custom';
  color?: string;
  icon?: string;
  latitude?: number;
  longitude?: number;
}
