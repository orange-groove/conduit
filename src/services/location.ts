import * as Location from 'expo-location';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiClient } from './api';
import { UserLocation, EventUserLocation } from '../types';

// Conditionally import TaskManager - only available in development builds
let TaskManager: any = null;
try {
  TaskManager = require('expo-task-manager');
} catch (error) {
  console.log('⚠️ TaskManager not available - background location will be limited to foreground only');
}

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
}

// Background location task name
const BACKGROUND_LOCATION_TASK = 'background-location-task';

// Register background location task (only if TaskManager is available)
if (TaskManager) {
  TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }: { data: any; error: any }) => {
    if (error) {
      console.error('❌ Background location task error:', error);
      return;
    }
    
    if (data) {
      const { locations } = data as any;
      console.log('📍 Background location update:', locations);
      
      // Update server with background location
      if (locations && locations.length > 0) {
        const location = locations[0];
        const locationData: LocationCoordinates = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy,
          heading: location.coords.heading,
          speed: location.coords.speed,
        };
        
        // Update server in background (using correct format)
        try {
          await apiClient.updateLocation({
            latitude: locationData.latitude,
            longitude: locationData.longitude,
            accuracy: locationData.accuracy,
            heading: locationData.heading,
            speed: locationData.speed,
            event_id: undefined, // Will be set when app is active
          });
        } catch (error) {
          console.error('❌ Error updating background location:', error);
        }
      }
    }
  });
} else {
  console.log('⚠️ Background location task not registered - TaskManager unavailable');
}

class LocationService {
  private watchId: Location.LocationSubscription | null = null;
  private locationHandlers: Set<(location: LocationCoordinates) => void> = new Set();
  private isTracking = false;
  private currentEventId: string | null = null;
  private lastLocation: LocationCoordinates | null = null;
  private lastUpdateTime: number = 0;
  private isSharing = false; // ✅ Location sharing state

  async requestLocationPermission(): Promise<boolean> {
    try {
      console.log('🔐 Requesting location permission...');
      
      // Request foreground permission first
      const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
      
      console.log('📱 Foreground permission result:', foregroundStatus);
      
      if (foregroundStatus !== 'granted') {
        console.log('❌ Foreground location permission denied');
        Alert.alert(
          'Permission Required',
          'Location permission is required to use this feature. Please enable it in your device settings.',
          [{ text: 'OK' }]
        );
        return false;
      }

      // Request background permission for continuous tracking
      const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
      
      console.log('📱 Background permission result:', backgroundStatus);
      
      if (backgroundStatus !== 'granted') {
        console.log('⚠️ Background location permission denied - tracking will only work when app is active');
        Alert.alert(
          'Background Location',
          'Background location permission is recommended for continuous tracking. You can enable it in Settings > Privacy & Security > Location Services.',
          [{ text: 'OK' }]
        );
      } else {
        console.log('✅ Background location permission granted');
      }
      
      return true;
    } catch (error) {
      console.error('❌ Error requesting location permission:', error);
      return false;
    }
  }

  async getCurrentLocation(): Promise<LocationCoordinates | null> {
    const hasPermission = await this.requestLocationPermission();
    if (!hasPermission) {
      return null;
    }

    try {
      console.log('📍 Getting current location...');
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const { latitude, longitude, accuracy, heading, speed } = location.coords;
      
      return {
        latitude,
        longitude,
        accuracy: accuracy || undefined,
        heading: heading || undefined,
        speed: speed || undefined,
      };
    } catch (error) {
      console.error('❌ Error getting current location:', error);
      Alert.alert('Location Error', 'Unable to get your current location.');
      return null;
    }
  }

  async startLocationTracking(eventId?: string): Promise<boolean> {
    if (this.isTracking) {
      return true;
    }

    const hasPermission = await this.requestLocationPermission();
    if (!hasPermission) {
      return false;
    }

    try {
      console.log('🚀 Starting location tracking...');
      this.currentEventId = eventId || null;
      
      // Check if background location is available
      const backgroundPermission = await Location.getBackgroundPermissionsAsync();
      const hasBackgroundPermission = backgroundPermission.status === 'granted';
      console.log('📱 Background permission available:', hasBackgroundPermission);
      
      if (hasBackgroundPermission && TaskManager) {
        // Start background location tracking
        await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 300000, // ✅ 5 minutes in background (reduced frequency)
          distanceInterval: 200, // ✅ 200 meters (reduced sensitivity)
          foregroundService: {
            notificationTitle: 'Conduit Location Tracking',
            notificationBody: 'Tracking your location for event participants',
            notificationColor: '#007AFF',
          },
        });
        console.log('✅ Background location tracking started');
      } else if (hasBackgroundPermission && !TaskManager) {
        console.log('⚠️ Background permission granted but TaskManager unavailable - using foreground tracking only');
      }
      
      // Start foreground location tracking
      this.watchId = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced, // ✅ Reduced accuracy for efficiency
          timeInterval: 60000, // ✅ 1 minute (reduced frequency)
          distanceInterval: 50, // ✅ 50 meters (reduced sensitivity)
        },
        (location) => {
          const { latitude, longitude, accuracy, heading, speed } = location.coords;
          const locationData: LocationCoordinates = {
            latitude,
            longitude,
            accuracy: accuracy || undefined,
            heading: heading || undefined,
            speed: speed || undefined,
          };

          // ✅ Smart filtering to reduce unnecessary updates
          if (this.shouldUpdateLocation(locationData)) {
            console.log('📍 Location update (filtered):', { latitude, longitude, accuracy });
            
            // Notify handlers
            this.notifyLocationHandlers(locationData);

            // Update server
            this.updateServerLocation(locationData, eventId);
          } else {
            console.log('📍 Location update skipped (filtered out)');
          }
        }
      );

      console.log('✅ Location tracking started successfully');
    } catch (error) {
      console.error('❌ Error starting location tracking:', error);
      Alert.alert('Location Tracking Error', 'Failed to start location tracking.');
      return false;
    }

    this.isTracking = true;
    return true;
  }

  async stopLocationTracking() {
    try {
      // Stop foreground tracking
      if (this.watchId !== null) {
        this.watchId.remove();
        this.watchId = null;
      }
      
      // Stop background tracking
      const backgroundPermission = await Location.getBackgroundPermissionsAsync();
      if (backgroundPermission.status === 'granted' && TaskManager) {
        await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
        console.log('🛑 Background location tracking stopped');
      }
      
      this.isTracking = false;
      this.currentEventId = null;
      console.log('🛑 Location tracking stopped');
    } catch (error) {
      console.error('❌ Error stopping location tracking:', error);
    }
  }

  // ✅ Backward compatible location update (works with current backend)
  private async updateServerLocation(location: LocationCoordinates, eventId?: string) {
    try {
      console.log('🌐 Updating server location:', location);
      
      // Use the existing apiClient method with LocationUpdateRequest format
      await apiClient.updateLocation({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        heading: location.heading,
        speed: location.speed,
        event_id: eventId,
      });
      console.log('✅ Current location updated successfully');
    } catch (error) {
      console.error('❌ Error updating server location:', error);
    }
  }

  onLocationUpdate(handler: (location: LocationCoordinates) => void) {
    this.locationHandlers.add(handler);
    return () => this.locationHandlers.delete(handler);
  }

  private notifyLocationHandlers(location: LocationCoordinates) {
    this.locationHandlers.forEach(handler => {
      try {
        handler(location);
      } catch (error) {
        console.error('Error in location handler:', error);
      }
    });
  }

  async getEventLocations(eventId: string): Promise<UserLocation[]> {
    try {
      const data = await apiClient.getEventLocations(eventId);
      try {
        console.log('📦 locationService.getEventLocations:', {
          eventId,
          count: Array.isArray(data) ? data.length : null,
          users: Array.isArray(data) ? data.map(d => d.user_id) : null,
        });
      } catch {}
      return data;
    } catch (error) {
      console.error('Error getting event locations:', error);
      return [];
    }
  }

  async getEventLatestUserLocations(eventId: string): Promise<EventUserLocation[]> {
    try {
      // ✅ Use current backend endpoint (backward compatible)
      const data = await apiClient.getEventLatestUserLocations(eventId);
      try {
        console.log('📦 locationService.getEventLatestUserLocations (current backend):', {
          eventId,
          count: Array.isArray(data) ? data.length : null,
          users: Array.isArray(data) ? data.map(d => d.user.id) : null,
        });
      } catch {}
      return data;
    } catch (error) {
      console.error('Error getting latest user locations:', error);
      return [];
    }
  }

  async getUserLocation(userId: string): Promise<UserLocation | null> {
    try {
      return await apiClient.getUserLocation(userId);
    } catch (error) {
      console.error('Error getting user location:', error);
      return null;
    }
  }

  isLocationTrackingActive(): boolean {
    return this.isTracking;
  }

  // ✅ Location Sharing Methods
  
  // ✅ Backward compatible location sharing (works with current backend)
  
  // Get current location sharing status (simulated for now)
  async getLocationSharingStatus(): Promise<boolean> {
    try {
      // For now, assume sharing is enabled if location tracking is active
      // This will be replaced when backend supports location sharing
      this.isSharing = this.isTracking;
      console.log('🔒 Location sharing status (simulated):', this.isSharing);
      return this.isSharing;
    } catch (error) {
      console.error('❌ Error getting location sharing status:', error);
      return false;
    }
  }

  // Toggle location sharing (simulated for now)
  async setLocationSharing(isShared: boolean): Promise<boolean> {
    try {
      console.log('🔒 Setting location sharing (simulated):', isShared);
      
      if (isShared && !this.isTracking) {
        // Start location tracking when sharing is enabled
        const success = await this.startLocationTracking();
        if (!success) {
          console.log('❌ Failed to start location tracking for sharing');
          return false;
        }
      } else if (!isShared && this.isTracking) {
        // Stop location tracking when sharing is disabled
        await this.stopLocationTracking();
      }
      
      this.isSharing = isShared;
      console.log('✅ Location sharing updated (simulated):', isShared);
      return true;
    } catch (error) {
      console.error('❌ Error setting location sharing:', error);
      return false;
    }
  }

  // Get user's current location (simulated for now)
  async getCurrentUserLocation(): Promise<LocationCoordinates | null> {
    try {
      // For now, return the last known location from tracking
      if (this.lastLocation) {
        return this.lastLocation;
      }
      
      // Fallback to getting current location
      const location = await this.getCurrentLocation();
      return location;
    } catch (error) {
      console.error('❌ Error getting current location:', error);
      return null;
    }
  }

  // Check if location sharing is enabled
  isLocationSharing(): boolean {
    return this.isSharing;
  }

  async hasBackgroundLocationPermission(): Promise<boolean> {
    try {
      const backgroundPermission = await Location.getBackgroundPermissionsAsync();
      return backgroundPermission.status === 'granted';
    } catch (error) {
      console.error('❌ Error checking background permission:', error);
      return false;
    }
  }

  async getCurrentEventId(): Promise<string | null> {
    return this.currentEventId;
  }

  // Method to update event ID for background tracking
  async updateEventForBackgroundTracking(eventId: string | null) {
    this.currentEventId = eventId;
    console.log('📱 Updated background tracking event ID:', eventId);
  }

  // Calculate distance between two points using Haversine formula
  calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth's radius in kilometers
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in kilometers
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  // ✅ Smart location filtering to reduce database load
  private shouldUpdateLocation(newLocation: LocationCoordinates): boolean {
    const now = Date.now();
    
    // Always update if no previous location
    if (!this.lastLocation) {
      this.lastLocation = newLocation;
      this.lastUpdateTime = now;
      return true;
    }
    
    // Time-based filtering: minimum 2 minutes between updates
    const timeSinceLastUpdate = now - this.lastUpdateTime;
    if (timeSinceLastUpdate < 120000) { // 2 minutes
      return false;
    }
    
    // Distance-based filtering: minimum 100 meters movement
    const distance = this.calculateDistance(
      this.lastLocation.latitude,
      this.lastLocation.longitude,
      newLocation.latitude,
      newLocation.longitude
    );
    
    if (distance < 0.1) { // 100 meters
      return false;
    }
    
    // Accuracy filtering: only update if accuracy is reasonable
    if (newLocation.accuracy && newLocation.accuracy > 100) { // 100 meters accuracy threshold
      return false;
    }
    
    // Update successful - store new location
    this.lastLocation = newLocation;
    this.lastUpdateTime = now;
    return true;
  }

  // Initialize automatic location tracking
  async initialize(): Promise<void> {
    try {
      console.log('🚀 LocationService: Initializing automatic location tracking...');
      
      // Check if already tracking
      if (this.isTracking) {
        console.log('📍 LocationService: Already tracking, skipping initialization');
        return;
      }
      
      // Request permissions first
      const hasPermission = await this.requestLocationPermission();
      if (!hasPermission) {
        console.log('❌ LocationService: Permission denied, cannot start automatic tracking');
        return;
      }
      
      // Start tracking automatically
      const success = await this.startLocationTracking();
      if (success) {
        console.log('✅ LocationService: Automatic location tracking initialized successfully');
      } else {
        console.log('⚠️ LocationService: Failed to initialize automatic location tracking');
      }
    } catch (error) {
      console.error('❌ LocationService: Error initializing automatic location tracking:', error);
    }
  }
}

export const locationService = new LocationService();
