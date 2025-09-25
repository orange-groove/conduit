import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator, Image, Modal, TextInput, FlatList, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Mapbox from '@rnmapbox/maps';
import { useRoute, useNavigation } from '@react-navigation/native';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { UserLocation, EventUserLocation, EventPin, CreatePinRequest } from '../../types';
import { locationService, LocationCoordinates } from '../../services/location';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../services/api';

type MapScreenRouteProp = RouteProp<RootStackParamList, 'Map'>;

// Remove CustomPin interface - using EventPin from types

interface LocationSearchResult {
  id: string;
  place_name: string;
  center: [number, number];
  text: string;
}

const MapScreen: React.FC = () => {
  const [currentLocation, setCurrentLocation] = useState<LocationCoordinates | null>(null);
  const [eventLocations, setEventLocations] = useState<UserLocation[]>([]);
  const [latestUserLocations, setLatestUserLocations] = useState<EventUserLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isTracking, setIsTracking] = useState(false);
  const [showMePopup, setShowMePopup] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<UserLocation | null>(null);
  
  // Event pins state
  const [eventPins, setEventPins] = useState<EventPin[]>([]);
  const [showAddPinModal, setShowAddPinModal] = useState(false);
  const [pinTitle, setPinTitle] = useState('');
  const [pinDescription, setPinDescription] = useState('');
  const [pinType, setPinType] = useState<'location' | 'meeting_point' | 'landmark' | 'custom'>('custom');
  const [pinColor, setPinColor] = useState('#FF3B30');
  const [pinIcon, setPinIcon] = useState('location');
  const [selectedLocation, setSelectedLocation] = useState<LocationCoordinates | null>(null);
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isLoadingPins, setIsLoadingPins] = useState(false);
  const [locationSelectionMode, setLocationSelectionMode] = useState<'search' | 'tap' | null>(null);
  const [isWaitingForMapTap, setIsWaitingForMapTap] = useState(false);
  
  const route = useRoute<MapScreenRouteProp>();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const cameraRef = useRef<Mapbox.Camera>(null);

  // Set Mapbox access token
  useEffect(() => {
    Mapbox.setAccessToken('pk.eyJ1IjoiYWdyb3ZlczMzMyIsImEiOiJjbWZ5NXBqbmIwaHo5MmpuNzlydWJuengwIn0.kVGBARZ0lKHa-PZhVq-Wlg');
  }, []);
  
  const { eventId } = route.params || {};

  // Location search using Mapbox Geocoding API
  const searchLocations = async (query: string) => {
    if (query.length < 3) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    try {
      setIsSearching(true);
      const accessToken = 'pk.eyJ1IjoiYWdyb3ZlczMzMyIsImEiOiJjbWZ5NXBqbmIwaHo5MmpuNzlydWJuengwIn0.kVGBARZ0lKHa-PZhVq-Wlg';
      const response = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${accessToken}&limit=5`
      );
      const data = await response.json();
      
      if (data.features) {
        setSearchResults(data.features.map((feature: any) => ({
          id: feature.id,
          place_name: feature.place_name,
          center: feature.center,
          text: feature.text
        })));
        setShowSearchResults(true);
      }
    } catch (error) {
      console.error('Error searching locations:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (locationSearchQuery) {
        searchLocations(locationSearchQuery);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [locationSearchQuery]);

  useEffect(() => {
    initializeLocation();
    
    if (eventId) {
      loadEventLocations();
      loadLatestUserLocations();
      loadEventPins();
    }
  }, []);

  // Debug isWaitingForMapTap state changes
  useEffect(() => {
    console.log('📌 isWaitingForMapTap changed to:', isWaitingForMapTap);
  }, [isWaitingForMapTap]);

  const initializeLocation = async () => {
    try {
      const location = await locationService.getCurrentLocation();
      if (location) {
        setCurrentLocation(location);
        // Center map on current location
        cameraRef.current?.flyTo([location.longitude, location.latitude], 1000);
      } else {
        console.log('❌ No location obtained');
      }
    } catch (error) {
      console.error('❌ Error getting initial location:', error);
      Alert.alert('Error', 'Unable to get your location');
    } finally {
      setIsLoading(false);
    }
  };

  const loadEventLocations = async () => {
    if (!eventId) return;
    
    try {
      const locations = await locationService.getEventLocations(eventId);
      console.log('🗺️ Event locations fetched:', {
        eventId,
        count: locations.length,
        locations
      });
      setEventLocations(locations);
    } catch (error) {
      console.error('Error loading event locations:', error);
      // If user is not a participant, show a message but don't crash
      if (error instanceof Error && error.message.includes('not a participant')) {
        console.log('User is not a participant in this event');
        setEventLocations([]);
      }
    }
  };

  const loadLatestUserLocations = async () => {
    if (!eventId) return;
    try {
      const data = await locationService.getEventLatestUserLocations(eventId);
      console.log('🗺️ Latest per user fetched:', {
        eventId,
        count: data.length,
        users: data.map(d => d.user.id),
      });
      setLatestUserLocations(data);
    } catch (error) {
      console.error('Error loading latest per user locations:', error);
    }
  };

  const toggleLocationTracking = async () => {
    console.log('🔄 Toggle location tracking, current state:', isTracking);
    if (isTracking) {
      await locationService.stopLocationTracking();
      setIsTracking(false);
      console.log('🛑 Stopped location tracking');
    } else {
      console.log('🚀 Starting location tracking...');
      
      // First, try to get current location immediately
      console.log('📍 Getting current location before starting tracking...');
      const currentLoc = await locationService.getCurrentLocation();
      console.log('📍 Current location before tracking:', currentLoc);
      
      if (currentLoc) {
        setCurrentLocation(currentLoc);
        cameraRef.current?.flyTo([currentLoc.longitude, currentLoc.latitude], 1000);
        console.log('📍 Map centered on current location');
      }
      
      const success = await locationService.startLocationTracking(eventId);
      console.log('🚀 Location tracking result:', success);
      if (success) {
        setIsTracking(true);
        console.log('✅ Location tracking started successfully');
        
        // Check if background location is available
        const hasBackgroundPermission = await locationService.hasBackgroundLocationPermission();
        if (hasBackgroundPermission) {
          console.log('✅ Background location tracking enabled - location will update even when app is closed');
        } else {
          console.log('⚠️ Background location not available - tracking only when app is active');
          console.log('💡 For full background tracking, use a development build or eject to bare React Native');
        }
        
        // Refresh event locations periodically
        const interval = setInterval(() => {
          if (eventId) {
            loadEventLocations();
          }
        }, 30000); // Every 30 seconds

        return () => clearInterval(interval);
      } else {
        console.log('❌ Failed to start location tracking');
        Alert.alert('Error', 'Failed to start location tracking. Please check your location permissions.');
      }
    }
  };

  const centerOnCurrentLocation = () => {
    if (currentLocation) {
      cameraRef.current?.flyTo([currentLocation.longitude, currentLocation.latitude], 1000);
    }
  };

  // Load event pins from backend
  const loadEventPins = async () => {
    if (!eventId) return;
    
    try {
      setIsLoadingPins(true);
      console.log('📌 Loading event pins for event:', eventId);
      const pins = await apiClient.getEventPins(eventId);
      console.log('📌 Loaded event pins:', pins.length);
      setEventPins(pins);
    } catch (error) {
      console.error('❌ Error loading event pins:', error);
      Alert.alert('Error', 'Failed to load event pins');
    } finally {
      setIsLoadingPins(false);
    }
  };

  // Pin management functions
  const openAddPinModal = () => {
    if (!eventId) {
      Alert.alert('Error', 'No event selected. Cannot add pins.');
      return;
    }
    console.log('📌 Opening add pin modal');
    setShowAddPinModal(true);
    
    // Only reset data if not in tap mode waiting state
    if (!isWaitingForMapTap) {
      setPinTitle('');
      setPinDescription('');
      setPinType('custom');
      setPinColor('#FF3B30');
      setPinIcon('location');
      setSelectedLocation(null);
      setLocationSearchQuery('');
      setSearchResults([]);
      setShowSearchResults(false);
      setLocationSelectionMode(null);
    } else {
      console.log('📌 Modal opened while in tap mode - preserving existing data');
    }
    
    setIsWaitingForMapTap(false);
  };

  const closeAddPinModal = () => {
    setShowAddPinModal(false);
    setPinTitle('');
    setPinDescription('');
    setPinType('custom');
    setPinColor('#FF3B30');
    setPinIcon('location');
    setSelectedLocation(null);
    setLocationSearchQuery('');
    setSearchResults([]);
    setShowSearchResults(false);
    setLocationSelectionMode(null);
    setIsWaitingForMapTap(false);
  };

  const selectSearchResult = (result: LocationSearchResult) => {
    setSelectedLocation({
      latitude: result.center[1],
      longitude: result.center[0]
    });
    setLocationSearchQuery(result.place_name);
    setShowSearchResults(false);
    setLocationSelectionMode('search');
  };

  const handleMapPress = (event: any) => {
    console.log('🗺️ Map pressed - isWaitingForMapTap:', isWaitingForMapTap, 'event:', event);
    console.log('🗺️ Map pressed - showAddPinModal:', showAddPinModal, 'locationSelectionMode:', locationSelectionMode);
    
    if (isWaitingForMapTap) {
      console.log('📌 Full event structure:', JSON.stringify(event, null, 2));
      
      // Try different ways to extract coordinates
      let latitude, longitude;
      
      if (event.geometry && event.geometry.coordinates) {
        [longitude, latitude] = event.geometry.coordinates;
      } else if (event.coordinates) {
        [longitude, latitude] = event.coordinates;
      } else if (event.point) {
        [longitude, latitude] = event.point;
      } else if (event.lngLat) {
        longitude = event.lngLat.lng;
        latitude = event.lngLat.lat;
      } else if (event.location) {
        longitude = event.location.longitude;
        latitude = event.location.latitude;
      }
      
      console.log('📌 Extracted coordinates:', { latitude, longitude });
      
      // Validate coordinates
      if (!latitude || !longitude || isNaN(latitude) || isNaN(longitude)) {
        console.error('❌ Invalid coordinates received:', { latitude, longitude });
        console.error('❌ Event structure:', event);
        Alert.alert('Error', 'Invalid location coordinates. Please try tapping the map again.');
        return;
      }
      
      setSelectedLocation({ latitude, longitude });
      setIsWaitingForMapTap(false); // Reset waiting state
      setLocationSelectionMode(null); // Reset mode after selection
      
      // Automatically create the pin after location is selected in tap mode
      console.log('📌 Location tapped, creating pin automatically');
      addCustomPin({ latitude, longitude });
    } else {
      console.log('📌 Map pressed but not waiting for tap');
    }
  };

  const handleAddPinButtonPress = () => {
    console.log('📌 Add Pin button pressed - locationSelectionMode:', locationSelectionMode, 'selectedLocation:', selectedLocation);
    
    // Validate pin data before proceeding
    if (!pinTitle || pinTitle.trim().length === 0) {
      Alert.alert('Error', 'Please enter a pin title');
      return;
    }
    
    if (!eventId) {
      Alert.alert('Error', 'No event selected');
      return;
    }
    
    if (locationSelectionMode === 'tap' && !selectedLocation) {
      console.log('📌 Tap mode - setting waiting state and closing modal');
      console.log('📌 Preserving pin data - Title:', pinTitle, 'Description:', pinDescription, 'Type:', pinType);
      setIsWaitingForMapTap(true);
      // Close modal but preserve the pin data
      setShowAddPinModal(false);
      // Don't reset pin data - keep it for when map is tapped
      setSelectedLocation(null);
      setLocationSearchQuery('');
      setSearchResults([]);
      setShowSearchResults(false);
      setLocationSelectionMode(null);
      console.log('📌 Modal closed, waiting for map tap. isWaitingForMapTap should be true');
      return;
    }
    
    // For search mode or when location is already selected, proceed with pin creation
    addCustomPin();
  };

  const addCustomPin = async (coordinates?: { latitude: number; longitude: number }) => {
    const locationToUse = coordinates || selectedLocation;
    console.log('📌 Adding pin - Title:', pinTitle, 'Location:', locationToUse, 'EventId:', eventId, 'Mode:', locationSelectionMode, 'isWaitingForMapTap:', isWaitingForMapTap);
    
    if (!pinTitle || pinTitle.trim().length === 0) {
      Alert.alert('Error', 'Please enter a pin title');
      return;
    }
    
    if (!eventId) {
      Alert.alert('Error', 'No event selected');
      return;
    }
    
    
    // If in search mode or location already selected, validate location
    if (locationSelectionMode === 'search' && !selectedLocation) {
      Alert.alert('Error', 'Please select a location from the search results');
      return;
    }
    
    if (!locationToUse || !locationToUse.latitude || !locationToUse.longitude) {
      Alert.alert('Error', 'Please select a location using search or tap on the map');
      return;
    }

    try {
      const pinData: CreatePinRequest = {
        event_id: eventId,
        title: pinTitle.trim(),
        description: pinDescription.trim() || undefined,
        pin_type: pinType,
        color: pinColor,
        icon: pinIcon,
        latitude: locationToUse.latitude,
        longitude: locationToUse.longitude,
      };

      console.log('📌 Creating pin:', pinData);
      const newPin = await apiClient.createPin(pinData);
      console.log('📌 Pin created:', newPin);
      
      setEventPins(prev => [...prev, newPin]);
      closeAddPinModal();
      
      // Center map on new pin
      cameraRef.current?.flyTo([locationToUse.longitude, locationToUse.latitude], 1000);
    } catch (error) {
      console.error('❌ Error creating pin:', error);
      Alert.alert('Error', `Failed to create pin: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const removeCustomPin = async (pinId: string) => {
    try {
      console.log('📌 Deleting pin:', pinId);
      await apiClient.deletePin(pinId);
      setEventPins(prev => prev.filter(pin => pin.id !== pinId));
    } catch (error) {
      console.error('❌ Error deleting pin:', error);
      Alert.alert('Error', `Failed to delete pin: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };



  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading map...</Text>
      </View>
    );
  }

  console.log('selectedParticipant', selectedParticipant);

  return (
    <View style={styles.container}>
      <Mapbox.MapView 
        style={styles.map} 
        styleURL={Mapbox.StyleURL.Street}
        onDidFinishLoadingMap={() => console.log('Map loaded successfully')}
        onPress={(event) => {
          console.log('🗺️ Raw Mapbox onPress event:', event);
          handleMapPress(event);
        }}
      >
        <Mapbox.Camera
          ref={cameraRef}
          zoomLevel={12}
          centerCoordinate={[
            (currentLocation?.longitude ?? -122.4194),
            (currentLocation?.latitude ?? 37.7749),
          ]}
        />
        {currentLocation && (
          <Mapbox.PointAnnotation
            id="me"
            coordinate={[currentLocation.longitude, currentLocation.latitude]}
            style={{ zIndex: 1000 }}
          >
            <TouchableOpacity activeOpacity={0.9} onPress={() => setShowMePopup((v) => !v)}>
              <View style={styles.meMarker}>
                {user?.avatar_url ? (
                  <Image source={{ uri: user.avatar_url }} style={styles.meAvatarImage} />
                ) : (
                  <Text style={styles.meAvatarText}>
                    {(user?.full_name?.charAt(0) || 'M').toUpperCase()}
                  </Text>
                )}
              </View>
            </TouchableOpacity>
          </Mapbox.PointAnnotation>
        )}
        {(latestUserLocations.length ? latestUserLocations.map(d => ({
              id: d.location?.id ?? d.user.id,
              user_id: d.user.id,
              full_name: d.user.full_name,
              avatar_url: d.user.avatar_url,
              latitude: d.location?.latitude,
              longitude: d.location?.longitude,
            })) : [])
          .filter(l => {
            console.log('🔍 Participant data:', {
              user_id: l.user_id,
              full_name: l.full_name,
              has_coords: Number.isFinite(l.longitude as number) && Number.isFinite(l.latitude as number),
              coords: { lat: l.latitude, lng: l.longitude }
            });
            return true; // Show all participants including yourself
          })
          .filter(l => Number.isFinite(l.longitude as number) && Number.isFinite(l.latitude as number))
          .map((location, idx) => {
            const stringId = (location.id ?? `${location.user_id ?? 'unknown'}-${idx}`).toString();
            return (
              <Mapbox.PointAnnotation
                key={stringId}
                id={stringId}
                coordinate={[location.longitude as number, location.latitude as number]}
                style={{ zIndex: 1000 }}
              >
                <TouchableOpacity 
                  activeOpacity={0.9} 
                  onPress={() =>                   setSelectedParticipant({
                    id: location.id,
                    user_id: location.user_id,
                    latitude: location.latitude as number,
                    longitude: location.longitude as number,
                    timestamp: new Date().toISOString(),
                    // extra fields for popup display
                    full_name: location.full_name,
                    avatar_url: (location as any).avatar_url,
                  } as any)}
                >
                  <View style={styles.participantMarker}>
                    <Text style={styles.participantMarkerText}>
                      {(location.full_name?.charAt(0)?.toUpperCase() ?? 'U')}
                    </Text>
                  </View>
                </TouchableOpacity>
              </Mapbox.PointAnnotation>
            );
          })}
        
        {/* Event Pins */}
        {eventPins.map((pin) => (
          <Mapbox.MarkerView
            key={pin.id}
            id={pin.id}
            coordinate={[pin.longitude, pin.latitude]}
            allowOverlapWithPuck
            style={{ zIndex: 100 }}
          >
            <TouchableOpacity 
              activeOpacity={0.9}
              onPress={() => {
                Alert.alert(
                  pin.title,
                  `${pin.description || 'No description'}\n\nType: ${pin.pin_type}\nCreated: ${new Date(pin.created_at).toLocaleString()}`,
                  [
                    { text: 'Remove', style: 'destructive', onPress: () => removeCustomPin(pin.id) },
                    { text: 'OK', style: 'default' }
                  ]
                );
              }}
            >
              <View style={[styles.customPinMarker, { borderColor: pin.color }]}>
                <Ionicons name={pin.icon as any} size={24} color={pin.color} />
              </View>
            </TouchableOpacity>
          </Mapbox.MarkerView>
        ))}
      </Mapbox.MapView>

      {showMePopup && (
        <View style={styles.profilePopup}>
          <View style={styles.profileHeader}>
            {user?.avatar_url ? (
              <Image source={{ uri: user.avatar_url }} style={styles.popupAvatar} />
            ) : (
              <View style={styles.popupAvatarFallback}>
                <Text style={styles.popupAvatarText}>
                  {(user?.full_name?.charAt(0) || 'M').toUpperCase()}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.popupName}>{user?.full_name || 'Me'}</Text>
              <Text style={styles.popupSub}>Quick actions</Text>
            </View>
            <TouchableOpacity onPress={() => setShowMePopup(false)}>
              <Text style={styles.popupClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.popupActions}>
            <TouchableOpacity
              style={styles.popupButton}
              onPress={() => {
                setShowMePopup(false);
                navigation.navigate('Main', { screen: 'Profile' });
              }}
            >
              <Text style={styles.popupButtonText}>View Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.popupButton, styles.popupButtonSecondary]}
              onPress={() => {
                setShowMePopup(false);
                navigation.navigate('Main', { screen: 'Messages' });
              }}
            >
              <Text style={[styles.popupButtonText, { color: '#007AFF' }]}>Message</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {selectedParticipant && (
        <View style={styles.profilePopup}>
          <View style={styles.profileHeader}>
            {((selectedParticipant as any).avatar_url) ? (
              <Image source={{ uri: (selectedParticipant as any).avatar_url }} style={styles.popupAvatar} />
            ) : (
              <View style={styles.participantAvatar}>
                <Text style={styles.participantAvatarText}>
                  {(((selectedParticipant as any).full_name?.[0] ?? selectedParticipant.user_id?.[0] ?? 'U').toUpperCase())}
                </Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.popupName}>
                {(selectedParticipant as any).full_name || 'Participant'}
              </Text>
              
            </View>
            <TouchableOpacity onPress={() => setSelectedParticipant(null)}>
              <Text style={styles.popupClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.popupActions}>
            <TouchableOpacity
              style={styles.popupButton}
              onPress={() => {
                setSelectedParticipant(null);
                if (selectedParticipant.user_id === user?.id) {
                  navigation.navigate('Main', { screen: 'Profile' });
                } else {
                  navigation.navigate('UserProfile', { 
                    userId: selectedParticipant.user_id,
                    userName: 'Participant'
                  });
                }
              }}
            >
              <Text style={styles.popupButtonText}>View Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.popupButton, styles.popupButtonSecondary]}
              onPress={() => {
                setSelectedParticipant(null);
                navigation.navigate('Chat', { recipientId: selectedParticipant.user_id });
              }}
            >
              <Text style={[styles.popupButtonText, { color: '#007AFF' }]}>Message</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Add Pin Modal */}
      <Modal
        visible={showAddPinModal}
        animationType="slide"
        transparent={true}
        onRequestClose={closeAddPinModal}
      >
        <KeyboardAvoidingView 
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Custom Pin</Text>
              <TouchableOpacity onPress={closeAddPinModal}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Pin Title</Text>
              <TextInput
                style={styles.textInput}
                value={pinTitle}
                onChangeText={(text) => {
                  console.log('📌 Pin title changed:', text);
                  setPinTitle(text);
                }}
                placeholder="Enter pin title..."
                maxLength={50}
              />

              <Text style={styles.inputLabel}>Description (Optional)</Text>
              <TextInput
                style={styles.textInput}
                value={pinDescription}
                onChangeText={setPinDescription}
                placeholder="Enter description..."
                maxLength={200}
                multiline
                numberOfLines={2}
              />

              <Text style={styles.inputLabel}>Pin Type</Text>
              <View style={styles.pinTypeContainer}>
                {(['location', 'meeting_point', 'landmark', 'custom'] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.pinTypeButton,
                      pinType === type && styles.pinTypeButtonSelected
                    ]}
                    onPress={() => setPinType(type)}
                  >
                    <Text style={[
                      styles.pinTypeButtonText,
                      pinType === type && styles.pinTypeButtonTextSelected
                    ]}>
                      {type.replace('_', ' ').toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Select Location Method</Text>
              <View style={styles.locationSelectionContainer}>
                <TouchableOpacity
                  style={[
                    styles.locationOptionButton,
                    locationSelectionMode === 'search' && styles.locationOptionButtonSelected
                  ]}
                  onPress={() => {
                    console.log('🔍 Search location selected');
                    setLocationSelectionMode('search');
                    setSelectedLocation(null);
                    setLocationSearchQuery('');
                  }}
                >
                  <Ionicons name="search" size={20} color={locationSelectionMode === 'search' ? '#007AFF' : '#666'} />
                  <Text style={[
                    styles.locationOptionText,
                    locationSelectionMode === 'search' && styles.locationOptionTextSelected
                  ]}>
                    Search
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.locationOptionButton,
                    locationSelectionMode === 'tap' && styles.locationOptionButtonSelected,
                    { marginRight: 0 }
                  ]}
                  onPress={() => {
                    console.log('👆 Tap location selected');
                    setLocationSelectionMode('tap');
                    setSelectedLocation(null);
                    setLocationSearchQuery('');
                    setShowSearchResults(false);
                  }}
                >
                  <Ionicons name="hand-left" size={20} color={locationSelectionMode === 'tap' ? '#007AFF' : '#666'} />
                  <Text style={[
                    styles.locationOptionText,
                    locationSelectionMode === 'tap' && styles.locationOptionTextSelected
                  ]}>
                    Tap Map
                  </Text>
                </TouchableOpacity>
              </View>

              {locationSelectionMode === 'search' && (
                <>
                  <View style={styles.locationInputContainer}>
                    <TextInput
                      style={styles.locationInput}
                      value={locationSearchQuery}
                      onChangeText={setLocationSearchQuery}
                      placeholder="Search for a location..."
                      maxLength={100}
                    />
                    {isSearching && <ActivityIndicator size="small" color="#007AFF" />}
                  </View>

                  {showSearchResults && (
                    <FlatList
                      data={searchResults}
                      keyExtractor={(item) => item.id}
                      renderItem={({ item }) => (
                        <TouchableOpacity
                          style={styles.searchResultItem}
                          onPress={() => selectSearchResult(item)}
                        >
                          <Text style={styles.searchResultText}>{item.place_name}</Text>
                        </TouchableOpacity>
                      )}
                      style={styles.searchResultsList}
                    />
                  )}
                </>
              )}

              {locationSelectionMode === 'tap' && (
                <View style={styles.tapInstructionContainer}>
                  <Ionicons name="hand-left" size={24} color="#007AFF" />
                  <Text style={styles.tapInstruction}>
                    Click "Ready to Tap Map" then tap anywhere on the map to add the pin
                  </Text>
                </View>
              )}

              {selectedLocation && selectedLocation.latitude && selectedLocation.longitude && (
                <View style={styles.selectedLocationContainer}>
                  <Text style={styles.selectedLocationText}>
                    Selected: {selectedLocation.latitude.toFixed(4)}, {selectedLocation.longitude.toFixed(4)}
                  </Text>
                </View>
              )}
            </ScrollView>
            
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={closeAddPinModal}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.addButton]}
                onPress={handleAddPinButtonPress}
              >
                <Text style={styles.addButtonText}>
                  {locationSelectionMode === 'tap' ? 'Ready to Tap Map' : 'Add Pin'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {isWaitingForMapTap && (
        <View style={styles.waitingIndicator}>
          <Text style={styles.waitingText}>Tap anywhere on the map to add pin</Text>
        </View>
      )}

      <View style={styles.controls}>
        <TouchableOpacity
          style={styles.controlButton}
          onPress={openAddPinModal}
        >
          <Ionicons name="add" size={22} color="#007AFF" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.controlButton}
          onPress={async () => {
            console.log('📍 Manual location request...');
            const location = await locationService.getCurrentLocation();
            console.log('📍 Manual location result:', location);
            if (location) {
              setCurrentLocation(location);
              cameraRef.current?.flyTo([location.longitude, location.latitude], 1000);
            }
          }}
        >
          <Ionicons name="navigate-outline" size={22} color="#007AFF" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.trackingButton,
            isTracking ? styles.trackingActive : styles.trackingInactive
          ]}
          onPress={toggleLocationTracking}
        >
          <Text style={styles.trackingButtonText}>
            {isTracking ? 'Stop Tracking' : 'Start Tracking'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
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
  map: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  controls: {
    position: 'absolute',
    bottom: 24,
    right: 12,
    flexDirection: 'column',
    gap: 12,
    alignItems: 'flex-end',
  },
  controlButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  controlButtonIcon: {
    fontSize: 20,
    color: '#007AFF',
    transform: [{ rotate: '45deg' }],
  },
  trackingButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  trackingActive: {
    backgroundColor: '#FF3B30',
  },
  trackingInactive: {
    backgroundColor: '#34C759',
  },
  trackingButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  info: {
    position: 'absolute',
    bottom: 50,
    left: 16,
    right: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  infoText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1D1D1F',
    marginBottom: 4,
  },
  infoSubtext: {
    fontSize: 14,
    color: '#666666',
  },
  meMarker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  meAvatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  meAvatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  participantMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FF3B30',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  participantMarkerText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  participantAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FF3B30',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  participantAvatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  profilePopup: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 24,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 8,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  popupAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 10,
  },
  popupAvatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  popupAvatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  popupName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
  },
  popupSub: {
    fontSize: 12,
    color: '#8E8E93',
  },
  popupClose: {
    fontSize: 18,
    color: '#8E8E93',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  popupActions: {
    flexDirection: 'row',
    gap: 10,
  },
  popupButton: {
    flex: 1,
    backgroundColor: '#007AFF',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  popupButtonSecondary: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#007AFF',
  },
  popupButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  // Custom Pin Styles
  customPinMarker: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: '#FF3B30',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    width: '100%',
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1D1D1F',
  },
  modalBody: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1D1D1F',
    marginBottom: 8,
    marginTop: 16,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    backgroundColor: '#FFFFFF',
  },
  locationInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  locationInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 16,
  },
  searchResultsList: {
    maxHeight: 150,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#D1D1D6',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  searchResultItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5E5',
  },
  searchResultText: {
    fontSize: 14,
    color: '#1D1D1F',
  },
  tapInstruction: {
    fontSize: 14,
    color: '#666666',
    textAlign: 'center',
    marginTop: 12,
    fontStyle: 'italic',
  },
  selectedLocationContainer: {
    backgroundColor: '#F2F2F7',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  selectedLocationText: {
    fontSize: 12,
    color: '#666666',
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 8,
  },
  cancelButton: {
    backgroundColor: '#F2F2F7',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#666666',
  },
  addButton: {
    backgroundColor: '#007AFF',
  },
  addButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  // Pin Type Styles
  pinTypeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 16,
  },
  pinTypeButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#F2F2F7',
    marginRight: 8,
    marginBottom: 8,
  },
  pinTypeButtonSelected: {
    backgroundColor: '#007AFF',
  },
  pinTypeButtonText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#666666',
  },
  pinTypeButtonTextSelected: {
    color: '#FFFFFF',
  },
  // Location Selection Styles
  locationSelectionContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  locationOptionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#F2F2F7',
    borderWidth: 2,
    borderColor: 'transparent',
    marginRight: 6,
  },
  locationOptionButtonSelected: {
    backgroundColor: '#E3F2FD',
    borderColor: '#007AFF',
  },
  locationOptionText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '500',
    color: '#666666',
  },
  locationOptionTextSelected: {
    color: '#007AFF',
  },
  tapInstructionContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    backgroundColor: '#F0F8FF',
    borderRadius: 8,
    marginBottom: 16,
  },
  // Waiting for map tap indicator
  waitingIndicator: {
    position: 'absolute',
    top: 100,
    left: 20,
    right: 20,
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    zIndex: 1000,
  },
  waitingText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default MapScreen;
