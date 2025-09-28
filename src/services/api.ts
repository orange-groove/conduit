import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AuthTokens,
  LoginRequest,
  RegisterRequest,
  User,
  Event,
  CreateEventRequest,
  Message,
  SendMessageRequest,
  UserLocation,
  LocationUpdateRequest,
  AgendaItem,
  CreateAgendaItemRequest,
  VideoCall,
  EventInvitation,
  EventParticipants,
  CreateInvitationRequest,
  RespondToInvitationRequest,
  EventUserLocation,
  EventPin,
  CreatePinRequest,
  UpdatePinRequest,
} from '../types';

export const API_BASE_URL = 'http://10.0.0.86:8000/api/v1';
// const API_BASE_URL = 'https://conduit-service.onrender.com/api/v1';

class ApiClient {
  private baseUrl: string;
  private authToken: string | null = null;
  private refreshToken: string | null = null;
  private onAuthStateChange?: (isAuthenticated: boolean) => void;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    this.loadAuthTokens();
  }

  setAuthStateChangeCallback(callback: (isAuthenticated: boolean) => void) {
    this.onAuthStateChange = callback;
  }

  private async loadAuthTokens() {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const refreshToken = await AsyncStorage.getItem('refresh_token');
      this.authToken = token;
      this.refreshToken = refreshToken;
      
      console.log('🔐 Tokens loaded from storage:', {
        authToken: token ? 'Present' : 'Missing',
        refreshToken: refreshToken ? 'Present' : 'Missing',
        authTokenLength: token?.length || 0,
        refreshTokenLength: refreshToken?.length || 0,
      });
    } catch (error) {
      console.error('Error loading auth tokens:', error);
    }
  }

  private async saveAuthTokens(tokens: AuthTokens) {
    try {
      console.log('💾 Saving tokens to storage...', {
        has_access_token: !!tokens.access_token,
        has_refresh_token: !!tokens.refresh_token,
      });

      await AsyncStorage.setItem('auth_token', tokens.access_token);
      this.authToken = tokens.access_token;
      
      if (tokens.refresh_token) {
        await AsyncStorage.setItem('refresh_token', tokens.refresh_token);
        this.refreshToken = tokens.refresh_token;
      } else {
        // Ensure any old refresh token is removed if backend didn't return one
        await AsyncStorage.removeItem('refresh_token');
        this.refreshToken = null;
      }

      const [storedAccess, storedRefresh] = await Promise.all([
        AsyncStorage.getItem('auth_token'),
        AsyncStorage.getItem('refresh_token'),
      ]);
      console.log('✅ Tokens persisted:', {
        access_present: !!storedAccess,
        refresh_present: !!storedRefresh,
        refresh_preview: storedRefresh ? storedRefresh.substring(0, 12) + '...' : null,
      });
    } catch (error) {
      console.error('Error saving auth tokens:', error);
    }
  }

  private async clearAuthTokens() {
    try {
      await AsyncStorage.removeItem('auth_token');
      await AsyncStorage.removeItem('refresh_token');
      this.authToken = null;
      this.refreshToken = null;
      
      // Notify AuthContext that user is no longer authenticated
      if (this.onAuthStateChange) {
        this.onAuthStateChange(false);
      }
    } catch (error) {
      console.error('Error clearing auth tokens:', error);
    }
  }

  private getHeaders(includeAuth = true): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (includeAuth && this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    } else {
      console.log('❌ No auth token available');
    }

    return headers;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    
    // Skip authentication for public endpoints
    const isPublicEndpoint = endpoint.includes('/auth/register') || 
                           endpoint.includes('/auth/login') ||
                           endpoint.includes('/auth/refresh');
    
    const config: RequestInit = {
      ...options,
      headers: {
        ...this.getHeaders(!isPublicEndpoint),
        ...options.headers,
      },
    };

    try {
      // Only check auth token for authenticated endpoints
      if (!isPublicEndpoint) {
        const hasAuthHeader = !!(config.headers as any)?.Authorization;
        if (!hasAuthHeader && !this.authToken) {
          console.log('⏳ Auth token missing before request, hydrating from storage...');
          await this.loadAuthTokens();
          if (!this.authToken) {
            console.log('⏳ Auth not ready: no token available yet');
            const notReadyError = new Error('AUTH_NOT_READY');
            (notReadyError as any).status = 0;
            throw notReadyError;
          }
          // Rebuild headers with the newly loaded token
          config.headers = {
            ...this.getHeaders(),
            ...options.headers,
          } as any;
        }
      }

      const response = await fetch(url, config);
      
      // Handle 401 with automatic token refresh
      if (response.status === 401) {
        console.log('🔄 401 detected, attempting token refresh...');
        console.log('🔄 Current auth token:', this.authToken ? 'Present' : 'Missing');
        console.log('🔄 Current refresh token:', this.refreshToken ? 'Present' : 'Missing');
        console.log('🔄 Request URL:', url);
        console.log('🔄 Request method:', config.method || 'GET');
        
        try {
          const refreshed = await this.getRefreshToken();
          console.log('🔄 Refresh result:', refreshed);
          
          if (refreshed) {
            console.log('✅ Token refreshed, retrying request...');
            const retryConfig: RequestInit = {
              ...config,
              headers: {
                ...this.getHeaders(),
                ...options.headers,
              },
            };
            console.log('🔄 Retrying with new headers:', this.getHeaders());
            const retryResponse = await fetch(url, retryConfig);
            
            if (!retryResponse.ok) {
              const errorData = await retryResponse.json().catch(() => ({}));
              console.log('❌ Retry failed:', retryResponse.status, errorData);
              const error = new Error(errorData.detail || `HTTP ${retryResponse.status}`);
              (error as any).status = retryResponse.status;
              throw error;
            }

            const contentType = retryResponse.headers.get('content-type');
            if (contentType && contentType.includes('application/json')) {
              return await retryResponse.json();
            }
            return {} as T;
          } else {
            console.log('❌ Token refresh failed, but preserving tokens - user stays logged in');
            const error = new Error('Authentication failed - please try again');
            (error as any).status = 401;
            throw error;
          }
        } catch (refreshError) {
          console.log('❌ Error during refresh process:', refreshError);
          // Only clear tokens if the refresh endpoint itself failed with 401/404
          if ((refreshError as any)?.status === 401 || (refreshError as any)?.status === 404) {
            console.log('❌ Refresh endpoint failed, clearing tokens');
            await this.clearAuthTokens();
          } else {
            console.log('❌ Network or other error during refresh, preserving tokens');
          }
          const error = new Error('Authentication failed');
          (error as any).status = 401;
          throw error;
        }
      }
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const error = new Error(errorData.detail || `HTTP ${response.status}`);
        (error as any).status = response.status;
        throw error;
      }

      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        return await response.json();
      }
      
      return {} as T;
    } catch (error) {
      console.error(`API request failed: ${url}`, error);
      throw error;
    }
  }

  // Health check
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl.replace('/api/v1', '')}/health`, {
        method: 'GET',
        timeout: 5000,
      } as any);
      return response.ok;
    } catch (error) {
      console.error('Health check failed:', error);
      return false;
    }
  }

  // Authentication
  async login(data: LoginRequest): Promise<AuthTokens> {
    console.log('Attempting login with OAuth2PasswordRequestForm format for:', data.username);

    try {
      // Use OAuth2PasswordRequestForm format (raw x-www-form-urlencoded)
      const body = `username=${encodeURIComponent(data.username)}&password=${encodeURIComponent(
        data.password
      )}&grant_type=password`;

      console.log('Sending login request to:', `${this.baseUrl}/auth/login`);
      console.log('Request headers:', {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        Accept: 'application/json',
      });
      console.log('Request body:', body);

      const response = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Accept: 'application/json',
        },
        body,
      });

      console.log('Login response status:', response.status);
      console.log('Response headers:', Object.fromEntries(response.headers.entries()));

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Login failed:', response.status, errorData);
        const errorMessage = errorData.detail || errorData.message || `Login failed (${response.status})`;
        throw new Error(errorMessage);
      }

      const tokens: AuthTokens = await response.json();
      console.log('Login successful, received tokens:', { 
        token_type: tokens.token_type,
        has_access_token: !!tokens.access_token,
        has_refresh_token: !!tokens.refresh_token,
      });
      
      await this.saveAuthTokens(tokens);

      try {
        const storedAccess = await AsyncStorage.getItem('auth_token');
        const storedRefresh = await AsyncStorage.getItem('refresh_token');
        console.log('🔐 Tokens saved to storage:', {
          access_present: !!storedAccess,
          refresh_present: !!storedRefresh,
          refresh_preview: storedRefresh ? storedRefresh.substring(0, 12) + '...' : null,
        });
      } catch (e) {
        console.log('⚠️ Could not verify stored tokens:', e);
      }
      return tokens;
    } catch (error) {
      console.error('Login error:', error);
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error during login');
    }
  }

  async register(data: RegisterRequest): Promise<User> {
    try {
      console.log('Attempting registration with data:', { 
        email: data.email, 
        full_name: data.full_name,
        // Don't log password for security
      });
      
      const result = await this.request<User>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      
      console.log('Registration successful:', result);
      return result;
    } catch (error) {
      console.error('Registration failed:', error);
      throw error;
    }
  }

  async getCurrentUser(): Promise<User> {
    return this.request<User>('/auth/me');
  }

  async updateProfile(data: Partial<User>): Promise<User> {
    return this.request<User>('/auth/me', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async logout(): Promise<void> {
    await this.clearAuthTokens();
  }

  // Check if token is expired (similar to backend example)
  isTokenExpired(): boolean {
    // For now, we'll rely on 401 responses to detect expiry
    // In a real app, you'd store and check the actual expiry time
    return false;
  }

  // Refresh token method
  async getRefreshToken(): Promise<boolean> {
    console.log('🔄 getRefreshToken called - current state:', {
      authToken: this.authToken ? 'Present' : 'Missing',
      refreshToken: this.refreshToken ? 'Present' : 'Missing',
    });
    
    if (!this.refreshToken) {
      console.log('❌ No refresh token in memory; hydrating from storage...');
      await this.loadAuthTokens();
      if (!this.refreshToken) {
        console.log('❌ No refresh token available after hydration');
        return false;
      }
      console.log('✅ Refresh token loaded from storage');
    }

    // If we don't have an access token, we can't refresh
    if (!this.authToken) {
      console.log('❌ No access token available for refresh');
      return false;
    }

    try {
      console.log('🔄 Attempting to refresh token...');
      console.log('🔄 Access token value:', this.authToken.substring(0, 20) + '...');
      console.log('🔄 Refresh endpoint:', `${this.baseUrl}/auth/refresh`);
      console.log('🔄 Full URL:', `${this.baseUrl}/auth/refresh`);
      
      // Use the access token in Authorization header (as per backend example)
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.authToken}`,
          'Content-Type': 'application/json',
        },
      });

      console.log('🔄 Refresh response status:', response.status);
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.log('❌ Token refresh failed:', response.status, errorData);
        console.log('❌ Error details:', JSON.stringify(errorData, null, 2));
        
        // Only clear tokens if refresh token is actually invalid (401) or endpoint doesn't exist (404)
        if (response.status === 401) {
          console.log('❌ Refresh token is invalid - this means user needs to login again');
          await this.clearAuthTokens();
        } else if (response.status === 404) {
          console.log('❌ Refresh endpoint not found - backend issue, clearing tokens');
          await this.clearAuthTokens();
        } else {
          console.log('❌ Refresh failed with status:', response.status, 'but preserving tokens for retry');
          // Don't clear tokens on other errors - might be temporary network issues
        }
        return false;
      }

      const tokens: AuthTokens = await response.json();
      console.log('✅ Token refreshed successfully');
      console.log('✅ New access token:', tokens.access_token.substring(0, 20) + '...');
      
      await this.saveAuthTokens(tokens);
      return true;
    } catch (error) {
      console.error('❌ Error refreshing token:', error);
      // Don't clear tokens on network errors, just return false
      return false;
    }
  }

  // Events
  async getEvents(): Promise<Event[]> {
    return this.request<Event[]>('/events/');
  }

  async getEvent(eventId: string): Promise<Event> {
    return this.request<Event>(`/events/${eventId}`);
  }

  async createEvent(data: CreateEventRequest): Promise<Event> {
    return this.request<Event>('/events/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateEvent(eventId: string, data: Partial<CreateEventRequest>): Promise<Event> {
    return this.request<Event>(`/events/${eventId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async joinEvent(eventId: string): Promise<void> {
    return this.request<void>(`/events/${eventId}/join`, {
      method: 'POST',
    });
  }

  async leaveEvent(eventId: string): Promise<void> {
    return this.request<void>(`/events/${eventId}/leave`, {
      method: 'POST',
    });
  }

  async removeEventParticipant(eventId: string, userId: string): Promise<void> {
    return this.request<void>(`/events/${eventId}/participants/${userId}`, {
      method: 'DELETE',
    });
  }

  async deleteEvent(eventId: string): Promise<void> {
    return this.request<void>(`/events/${eventId}`, {
      method: 'DELETE',
    });
  }

  // Messages
  async sendMessage(data: SendMessageRequest): Promise<Message> {
    return this.request<Message>('/messages/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getEventMessages(eventId: string): Promise<Message[]> {
    return this.request<Message[]>(`/messages/event/${eventId}`);
  }

  async getDirectMessages(otherUserId: string): Promise<Message[]> {
    return this.request<Message[]>(`/messages/direct/${otherUserId}`);
  }

  async markMessageAsRead(messageId: string): Promise<void> {
    return this.request<void>(`/messages/${messageId}/read`, {
      method: 'PUT',
    });
  }

  // ✅ Optimized Location Methods (UPSERT-based)
  
  // Update user's current location (UPSERT - single record per user)
  async updateCurrentLocation(locationData: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    heading?: number;
    speed?: number;
  }): Promise<boolean> {
    return this.request<boolean>('/location/update', {
      method: 'POST',
      body: JSON.stringify(locationData),
    });
  }

  // Get user's current location
  async getCurrentLocation(): Promise<UserLocation | null> {
    return this.request<UserLocation | null>('/location/me');
  }

  // Toggle location sharing
  async setLocationSharing(isShared: boolean): Promise<boolean> {
    return this.request<boolean>('/location/sharing', {
      method: 'POST',
      body: JSON.stringify({ is_shared: isShared }),
    });
  }

  // Legacy method for backward compatibility
  async updateLocation(data: LocationUpdateRequest): Promise<UserLocation> {
    console.log('⚠️ Using legacy updateLocation method - consider migrating to updateCurrentLocation');
    
    // Convert LocationUpdateRequest to UserLocation format that backend expects
    const userLocation = {
      id: `temp-${Date.now()}`, // Temporary ID - backend should generate real one
      user_id: '', // Will be set by backend from auth token
      event_id: data.event_id,
      latitude: data.latitude,
      longitude: data.longitude,
      accuracy: data.accuracy,
      heading: data.heading,
      speed: data.speed,
      timestamp: new Date().toISOString(),
    };
    
    return this.request<UserLocation>('/location/update', {
      method: 'POST',
      body: JSON.stringify(userLocation),
    });
  }

  // ✅ Optimized: Get event participants' locations (only those sharing)
  async getEventLocations(eventId: string): Promise<Array<{
    user_id: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    heading?: number;
    speed?: number;
    timestamp: string;
    is_shared: boolean;
    user: {
      id: string;
      full_name: string;
      avatar_url?: string;
    };
  }>> {
    const locations = await this.request<Array<any>>(`/location/event/${eventId}`);
    try {
      console.log('🌐 getEventLocations (optimized):', {
        eventId,
        count: Array.isArray(locations) ? locations.length : null,
        userIds: Array.isArray(locations) ? locations.map(l => l.user_id) : null,
      });
    } catch {}
    return locations;
  }

  // New: latest per user with embedded user object
  async getEventLatestUserLocations(eventId: string): Promise<EventUserLocation[]> {
    const data = await this.request<EventUserLocation[]>(`/location/event/${eventId}?latest_per_user=true&include_user=true`);
    try {
      console.log('🌐 data:', data);
    } catch {}
    return data;
  }

  async getUserLocation(userId: string): Promise<UserLocation> {
    return this.request<UserLocation>(`/location/user/${userId}`);
  }

 
  async getUserCalendar(startDate: string, endDate: string): Promise<AgendaItem[]> {
    return this.request<AgendaItem[]>(`/agenda/user/calendar?start_date=${startDate}&end_date=${endDate}`);
  }

  // Video Calls
  async createVideoCall(eventId?: string, isGroupCall = true): Promise<VideoCall> {
    return this.request<VideoCall>('/video/', {
      method: 'POST',
      body: JSON.stringify({ event_id: eventId, is_group_call: isGroupCall }),
    });
  }

  async getVideoCall(callId: string): Promise<VideoCall> {
    return this.request<VideoCall>(`/video/${callId}`);
  }

  async getVideoCallByEvent(eventId: string): Promise<VideoCall> {
    return this.request<VideoCall>(`/video/event/${eventId}`);
  }

  async joinVideoCall(callId: string): Promise<void> {
    return this.request<void>(`/video/${callId}/join`, {
      method: 'POST',
    });
  }

  async leaveVideoCall(callId: string): Promise<void> {
    return this.request<void>(`/video/${callId}/leave`, {
      method: 'POST',
    });
  }

  async endVideoCall(callId: string): Promise<void> {
    return this.request<void>(`/video/${callId}/end`, {
      method: 'POST',
    });
  }

  async removeParticipant(callId: string, userId: string): Promise<void> {
    return this.request<void>(`/video/${callId}/participants/${userId}`, {
      method: 'DELETE',
    });
  }

  async getActiveCalls(): Promise<VideoCall[]> {
    return this.request<VideoCall[]>('/video/');
  }

  // Event Pins
  async createPin(data: CreatePinRequest): Promise<EventPin> {
    return this.request<EventPin>('/pins/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getEventPins(eventId: string): Promise<EventPin[]> {
    return this.request<EventPin[]>(`/pins/event/${eventId}`);
  }

  async getPin(pinId: string): Promise<EventPin> {
    return this.request<EventPin>(`/pins/${pinId}`);
  }

  async updatePin(pinId: string, data: UpdatePinRequest): Promise<EventPin> {
    return this.request<EventPin>(`/pins/${pinId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deletePin(pinId: string): Promise<void> {
    return this.request<void>(`/pins/${pinId}`, {
      method: 'DELETE',
    });
  }

  async getEventPinsByType(eventId: string, pinType: string): Promise<EventPin[]> {
    return this.request<EventPin[]>(`/pins/event/${eventId}/type/${pinType}`);
  }

  async getEventPinsInBounds(eventId: string, bounds: {
    north: number;
    south: number;
    east: number;
    west: number;
  }): Promise<EventPin[]> {
    return this.request<EventPin[]>(`/pins/event/${eventId}/bounds?north=${bounds.north}&south=${bounds.south}&east=${bounds.east}&west=${bounds.west}`);
  }

  // Event Invitations
  async createInvitation(data: CreateInvitationRequest): Promise<EventInvitation> {
    return this.request<EventInvitation>('/invitations/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getEventInvitations(eventId: string): Promise<EventInvitation[]> {
    return this.request<EventInvitation[]>(`/invitations/event/${eventId}`);
  }

  async getMyInvitations(): Promise<EventInvitation[]> {
    return this.request<EventInvitation[]>('/invitations/my-invitations');
  }

  async respondToInvitation(data: RespondToInvitationRequest): Promise<EventInvitation> {
    return this.request<EventInvitation>('/invitations/respond', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getEventParticipants(eventId: string): Promise<EventParticipants> {
    return this.request<EventParticipants>(`/invitations/event/${eventId}/participants`);
  }

  // Agenda methods
  async getEventAgenda(eventId: string): Promise<AgendaItem[]> {
    return this.request<AgendaItem[]>(`/agenda/event/${eventId}`);
  }

  async createAgendaItem(data: CreateAgendaItemRequest): Promise<AgendaItem> {
    console.log('📅 API: Creating agenda item with data:', data);
    console.log('📅 API: Serialized data:', JSON.stringify(data));
    return this.request<AgendaItem>('/agenda/', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAgendaItem(agendaId: string, data: Partial<CreateAgendaItemRequest>): Promise<AgendaItem> {
    return this.request<AgendaItem>(`/agenda/${agendaId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteAgendaItem(agendaId: string): Promise<void> {
    return this.request<void>(`/agenda/${agendaId}`, {
      method: 'DELETE',
    });
  }

  // User lookup by email (for invitations)
  async getUserByEmail(email: string): Promise<User> {
    console.log('🔍 API: Getting user by email:', email);
    console.log('🔐 API: Current auth token:', this.authToken ? 'Present' : 'Missing');
    return this.request<User>(`/users/by-email/${encodeURIComponent(email)}`);
  }

  // User lookup by ID (for invitations)
  async getUserById(userId: string): Promise<User> {
    console.log('🔍 API: Getting user by ID:', userId);
    console.log('🔐 API: Current auth token:', this.authToken ? 'Present' : 'Missing');
    return this.request<User>(`/users/${userId}`);
  }

  // Search users (for autocomplete)
  async searchUsers(query: string): Promise<User[]> {
    console.log('🔍 API: Searching users with query:', query);
    console.log('🔐 API: Current auth token:', this.authToken ? 'Present' : 'Missing');
    return this.request<User[]>(`/users/search?q=${encodeURIComponent(query)}`);
  }

  // WebSocket helpers
  getWebSocketUrl(path: string): string {
    try {
      const base = new URL(this.baseUrl);
      const wsProtocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
      // Preserve base pathname (e.g., /api/v1) and append provided path
      return `${wsProtocol}//${base.host}${base.pathname}${path}`;
    } catch (e) {
      // Fallback to path-only if baseUrl parsing fails
      return path;
    }
  }

  getAuthToken(): string | null {
    return this.authToken;
  }
}

export const apiClient = new ApiClient(API_BASE_URL);
