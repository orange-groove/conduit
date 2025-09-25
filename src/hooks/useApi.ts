import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/api';
import { Event, User, EventInvitation, EventParticipants, CreateEventRequest, CreateInvitationRequest, RespondToInvitationRequest } from '../types';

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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invitations', 'my'] });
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
