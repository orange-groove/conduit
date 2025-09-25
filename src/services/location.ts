import * as Location from 'expo-location';
import { Platform, Alert } from 'react-native';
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
        
        // Update server in background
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
          timeInterval: 30000, // Update every 30 seconds in background
          distanceInterval: 50, // Update if moved 50 meters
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
          accuracy: Location.Accuracy.High,
          timeInterval: 10000, // Update every 10 seconds
          distanceInterval: 10, // Update if moved 10 meters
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

          console.log('📍 Location update:', { latitude, longitude, accuracy });

          // Notify handlers
          this.notifyLocationHandlers(locationData);

          // Update server
          this.updateServerLocation(locationData, eventId);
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

  private async updateServerLocation(location: LocationCoordinates, eventId?: string) {
    try {
      await apiClient.updateLocation({
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        heading: location.heading,
        speed: location.speed,
        event_id: eventId,
      });
    } catch (error) {
      console.error('Error updating server location:', error);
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
      const data = await apiClient.getEventLatestUserLocations(eventId);
      try {
        console.log('📦 locationService.getEventLatestUserLocations:', {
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
}

export const locationService = new LocationService();
