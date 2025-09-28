import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useAtom } from 'jotai';
import { openMapSettingsModalAtom } from '../stores/modalStore';

// Map header right component
const MapHeaderRight = () => {
  const [, openModal] = useAtom(openMapSettingsModalAtom);
  
  return (
    <TouchableOpacity
      style={{ marginRight: 16 }}
      onPress={() => {
        console.log('🍔 Hamburger menu pressed');
        openModal();
      }}
    >
      <Ionicons name="menu" size={24} color="#007AFF" />
    </TouchableOpacity>
  );
};

// Auth Screens
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';

// Main Screens
import EventsScreen from '../screens/events/EventsScreen';
import CreateEventScreen from '../screens/events/CreateEventScreen';
import EventDetailsScreen from '../screens/events/EventDetailsScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import UserProfileScreen from '../screens/profile/UserProfileScreen';
import CalendarScreen from '../screens/calendar/CalendarScreen';
import MessagesScreen from '../screens/messages/MessagesScreen';
import ChatScreen from '../screens/messages/ChatScreen';
import GroupChatScreen from '../screens/messages/GroupChatScreen';
import MapScreen from '../screens/location/MapScreen';
import VideoCallScreen from '../screens/video/VideoCallScreen';
import EventAgendaScreen from '../screens/agenda/EventAgendaScreen';

// Invitation Screens
import MyInvitationsScreen from '../screens/invitations/MyInvitationsScreen';
import EventInvitationsScreen from '../screens/invitations/EventInvitationsScreen';

// Loading Screen
import LoadingScreen from '../screens/LoadingScreen';

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
  Login: undefined;
  Register: undefined;
  Events: undefined;
  CreateEvent: undefined;
  EventDetails: { eventId: string };
  EventAgenda: { eventId: string; showAddModal?: boolean };
  Profile: undefined;
  UserProfile: { userId: string; userName?: string };
  Calendar: undefined;
  Messages: undefined;
  Chat: { eventId?: string; recipientId?: string };
  GroupChat: { eventId: string };
  Map: { eventId?: string };
  VideoCall: { callId: string };
  MyInvitations: undefined;
  EventInvitations: { eventId: string };
};

const Stack = createStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

const AuthNavigator = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
};

const MainTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#8E8E93',
      }}
    >
      <Tab.Screen 
        name="Events" 
        component={EventsScreen}
        options={{
          tabBarLabel: 'Events',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen 
        name="Messages" 
        component={MessagesScreen}
        options={{
          tabBarLabel: 'Messages',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubbles" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen 
        name="Calendar" 
        component={CalendarScreen}
        options={{
          tabBarLabel: 'Calendar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen 
        name="MyInvitations" 
        component={MyInvitationsScreen}
        options={{
          tabBarLabel: 'Invitations',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="mail" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen 
        name="Profile" 
        component={ProfileScreen}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
};

const MainNavigator = () => {
  return (
    <Stack.Navigator>
      <Stack.Screen 
        name="Main" 
        component={MainTabNavigator} 
        options={{ headerShown: false }}
      />
      <Stack.Screen 
        name="CreateEvent" 
        component={CreateEventScreen}
        options={{ title: 'Create Event' }}
      />
      <Stack.Screen 
        name="EventDetails" 
        component={EventDetailsScreen}
        options={{ title: 'Event Details' }}
      />
      <Stack.Screen 
        name="EventAgenda" 
        component={EventAgendaScreen}
        options={({ navigation }) => ({
          title: 'Event Agenda',
          headerRight: () => (
            <TouchableOpacity
              style={{ marginRight: 16 }}
              onPress={() => {
                // We'll need to pass this through navigation params
                navigation.setParams({ showAddModal: true });
              }}
            >
              <Ionicons name="add" size={24} color="#007AFF" />
            </TouchableOpacity>
          ),
        })}
      />
      <Stack.Screen 
        name="Chat" 
        component={ChatScreen}
        options={{ title: 'Chat' }}
      />
      <Stack.Screen 
        name="GroupChat" 
        component={GroupChatScreen}
        options={{ title: 'Group Chat' }}
      />
      <Stack.Screen 
        name="Map" 
        component={MapScreen}
        options={{
          title: 'Map',
          headerRight: () => <MapHeaderRight />,
        }}
      />
      <Stack.Screen 
        name="VideoCall" 
        component={VideoCallScreen}
        options={{ title: 'Video Call', presentation: 'modal' }}
      />
      <Stack.Screen 
        name="MyInvitations" 
        component={MyInvitationsScreen}
        options={{ title: 'My Invitations' }}
      />
      <Stack.Screen 
        name="EventInvitations" 
        component={EventInvitationsScreen}
        options={{ title: 'Event Participants' }}
      />
      <Stack.Screen 
        name="UserProfile" 
        component={UserProfileScreen}
        options={{ title: 'User Profile' }}
      />
    </Stack.Navigator>
  );
};

const AppNavigator: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      {isAuthenticated ? <MainNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
};

export default AppNavigator;
