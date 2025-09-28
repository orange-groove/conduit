import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/api';
import { 
  CreateEventRequest, 
  CreateInvitationRequest, 
  RespondToInvitationRequest,
  CreatePinRequest,
  UpdatePinRequest,
  RegisterRequest,
  LoginRequest,
  User,
  Event,
  EventParticipants,
  EventInvitation,
  EventPin,
  VideoCall,
  Message,
  AgendaItem,
  UserLocation,
  EventUserLocation
} from '../types';

// Events
export const useEvents = () => {
  return useQuery({
    queryKey: ['events'],
    queryFn: () => apiClient.getEvents(),
  });
};

export const useEvent = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId],
    queryFn: () => apiClient.getEvent(eventId),
    enabled: !!eventId,
  });
};

export const useCreateEvent = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: CreateEventRequest) => apiClient.createEvent(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
};

// User
export const useCurrentUser = () => {
  return useQuery({
    queryKey: ['user', 'me'],
    queryFn: () => apiClient.getCurrentUser(),
  });
};

// Invitations
export const useMyInvitations = () => {
  return useQuery({
    queryKey: ['invitations', 'my'],
    queryFn: () => apiClient.getMyInvitations(),
  });
};

export const useEventParticipants = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'participants'],
    queryFn: () => apiClient.getEventParticipants(eventId),
    enabled: !!eventId,
  });
};

export const useCreateInvitation = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: CreateInvitationRequest) => apiClient.createInvitation(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['event', variables.event_id, 'participants'] });
    },
  });
};

export const useRespondToInvitation = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: RespondToInvitationRequest) => apiClient.respondToInvitation(data),
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['invitations', 'my'] });
      // If invitation was accepted, also refresh events list
      if (variables.response === 'accepted') {
        queryClient.invalidateQueries({ queryKey: ['events'] });
      }
    },
  });
};

// User search
export const useSearchUsers = (query: string) => {
  return useQuery({
    queryKey: ['users', 'search', query],
    queryFn: () => apiClient.searchUsers(query),
    enabled: query.length >= 2,
    staleTime: 30 * 1000, // 30 seconds
  });
};

export const useUserByEmail = (email: string) => {
  return useQuery({
    queryKey: ['users', 'email', email],
    queryFn: () => apiClient.getUserByEmail(email),
    enabled: !!email,
  });
};

// Authentication
export const useRegister = () => {
  return useMutation({
    mutationFn: (data: RegisterRequest) => apiClient.register(data),
  });
};

export const useLogin = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: LoginRequest) => apiClient.login(data),
    onSuccess: () => {
      // Invalidate user queries after successful login
      queryClient.invalidateQueries({ queryKey: ['user'] });
    },
  });
};

export const useLogout = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: () => apiClient.logout(),
    onSuccess: () => {
      // Clear all cached data on logout
      queryClient.clear();
    },
  });
};

// Event mutations
export const useUpdateEvent = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: ({ eventId, data }: { eventId: string; data: Partial<CreateEventRequest> }) => 
      apiClient.updateEvent(eventId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['event', variables.eventId] });
    },
  });
};

export const useDeleteEvent = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (eventId: string) => apiClient.deleteEvent(eventId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
};

export const useJoinEvent = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (eventId: string) => apiClient.joinEvent(eventId),
    onSuccess: (_, eventId) => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['event', eventId] });
    },
  });
};

export const useLeaveEvent = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (eventId: string) => apiClient.leaveEvent(eventId),
    onSuccess: (_, eventId) => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['event', eventId] });
    },
  });
};

// Event participants
export const useRemoveEventParticipant = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: ({ eventId, userId }: { eventId: string; userId: string }) => 
      apiClient.removeEventParticipant(eventId, userId),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['event', variables.eventId, 'participants'] });
    },
  });
};

// Messages
export const useEventMessages = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'messages'],
    queryFn: () => apiClient.getEventMessages(eventId),
    enabled: !!eventId,
  });
};

// Location
export const useEventLocations = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'locations'],
    queryFn: () => apiClient.getEventLocations(eventId),
    enabled: !!eventId,
  });
};

export const useEventLatestUserLocations = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'latest-locations'],
    queryFn: () => apiClient.getEventLatestUserLocations(eventId),
    enabled: !!eventId,
  });
};

// Agenda
export const useEventAgenda = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'agenda'],
    queryFn: () => apiClient.getEventAgenda(eventId),
    enabled: !!eventId,
  });
};

// Video calls
export const useVideoCall = (callId: string) => {
  return useQuery({
    queryKey: ['video-call', callId],
    queryFn: () => apiClient.getVideoCall(callId),
    enabled: !!callId,
  });
};

export const useVideoCallByEvent = (eventId: string) => {
  return useQuery({
    queryKey: ['video-call', 'event', eventId],
    queryFn: () => apiClient.getVideoCallByEvent(eventId),
    enabled: !!eventId,
  });
};

export const useCreateVideoCall = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: ({ eventId, isGroupCall }: { eventId?: string; isGroupCall?: boolean }) => 
      apiClient.createVideoCall(eventId, isGroupCall),
    onSuccess: (_, variables) => {
      if (variables.eventId) {
        queryClient.invalidateQueries({ queryKey: ['video-call', 'event', variables.eventId] });
      }
    },
  });
};

export const useJoinVideoCall = () => {
  return useMutation({
    mutationFn: (callId: string) => apiClient.joinVideoCall(callId),
  });
};

export const useLeaveVideoCall = () => {
  return useMutation({
    mutationFn: (callId: string) => apiClient.leaveVideoCall(callId),
  });
};

export const useEndVideoCall = () => {
  return useMutation({
    mutationFn: (callId: string) => apiClient.endVideoCall(callId),
  });
};

export const useRemoveParticipant = () => {
  return useMutation({
    mutationFn: ({ callId, userId }: { callId: string; userId: string }) => 
      apiClient.removeParticipant(callId, userId),
  });
};

// Event Pins
export const useEventPins = (eventId: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'pins'],
    queryFn: () => apiClient.getEventPins(eventId),
    enabled: !!eventId,
  });
};

export const usePin = (pinId: string) => {
  return useQuery({
    queryKey: ['pin', pinId],
    queryFn: () => apiClient.getPin(pinId),
    enabled: !!pinId,
  });
};

export const useCreatePin = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (data: CreatePinRequest) => apiClient.createPin(data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['event', variables.event_id, 'pins'] });
    },
  });
};

export const useUpdatePin = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: ({ pinId, data }: { pinId: string; data: UpdatePinRequest }) => 
      apiClient.updatePin(pinId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pin', variables.pinId] });
      // Also invalidate event pins
      queryClient.invalidateQueries({ queryKey: ['event', 'pins'] });
    },
  });
};

export const useDeletePin = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: (pinId: string) => apiClient.deletePin(pinId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pins'] });
    },
  });
};

export const useEventPinsByType = (eventId: string, pinType: string) => {
  return useQuery({
    queryKey: ['event', eventId, 'pins', 'type', pinType],
    queryFn: () => apiClient.getEventPinsByType(eventId, pinType),
    enabled: !!eventId && !!pinType,
  });
};

export const useEventPinsInBounds = (eventId: string, bounds: { north: number; south: number; east: number; west: number }) => {
  return useQuery({
    queryKey: ['event', eventId, 'pins', 'bounds', bounds],
    queryFn: () => apiClient.getEventPinsInBounds(eventId, bounds),
    enabled: !!eventId && !!bounds,
  });
};
