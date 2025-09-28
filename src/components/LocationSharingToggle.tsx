import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { locationService } from '../services/location';
import { useAuth } from '../contexts/AuthContext';

interface LocationSharingToggleProps {
  onSharingChange?: (isSharing: boolean) => void;
  showDetails?: boolean;
  style?: any;
}

const LocationSharingToggle: React.FC<LocationSharingToggleProps> = ({
  onSharingChange,
  showDetails = true,
  style,
}) => {
  const [isSharing, setIsSharing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<any>(null);
  const { user } = useAuth();

  useEffect(() => {
    loadLocationStatus();
  }, []);

  const loadLocationStatus = async () => {
    try {
      setIsLoading(true);
      const sharingStatus = await locationService.getLocationSharingStatus();
      const location = await locationService.getCurrentUserLocation();
      
      setIsSharing(sharingStatus);
      setCurrentLocation(location);
      
      if (onSharingChange) {
        onSharingChange(sharingStatus);
      }
    } catch (error) {
      console.error('Error loading location status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleSharing = async (value: boolean) => {
    try {
      setIsLoading(true);
      
      if (value) {
        // Starting sharing - check if location tracking is active
        const isTracking = locationService.isLocationTrackingActive();
        if (!isTracking) {
          Alert.alert(
            'Location Tracking Required',
            'Location tracking must be enabled to share your location. Would you like to start location tracking?',
            [
              { text: 'Cancel', style: 'cancel' },
              { 
                text: 'Start Tracking', 
                onPress: async () => {
                  const success = await locationService.startLocationTracking();
                  if (success) {
                    await locationService.setLocationSharing(true);
                    setIsSharing(true);
                    if (onSharingChange) onSharingChange(true);
                  } else {
                    Alert.alert('Error', 'Failed to start location tracking');
                  }
                }
              }
            ]
          );
          return;
        }
      }
      
      const success = await locationService.setLocationSharing(value);
      if (success) {
        setIsSharing(value);
        if (onSharingChange) onSharingChange(value);
        
        // Refresh location data
        const location = await locationService.getCurrentUserLocation();
        setCurrentLocation(location);
      } else {
        Alert.alert('Error', 'Failed to update location sharing settings');
      }
    } catch (error) {
      console.error('Error toggling location sharing:', error);
      Alert.alert('Error', 'Failed to update location sharing settings');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading && !isSharing) {
    return (
      <View style={[styles.container, style]}>
        <ActivityIndicator size="small" color="#007AFF" />
        <Text style={styles.loadingText}>Loading location settings...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <View style={styles.header}>
        <View style={styles.titleContainer}>
          <Ionicons 
            name={isSharing ? "location" : "location-outline"} 
            size={20} 
            color={isSharing ? "#34C759" : "#8E8E93"} 
          />
          <Text style={styles.title}>Location Sharing</Text>
        </View>
        
        <Switch
          value={isSharing}
          onValueChange={handleToggleSharing}
          disabled={isLoading}
          trackColor={{ false: '#E5E5E5', true: '#34C759' }}
          thumbColor={isSharing ? '#FFFFFF' : '#FFFFFF'}
        />
      </View>

      {showDetails && (
        <View style={styles.details}>
          {isSharing ? (
            <View style={styles.sharingActive}>
              <Text style={styles.sharingText}>
                ✅ Your location is being shared with event participants
              </Text>
              {currentLocation && (
                <Text style={styles.locationText}>
                  📍 Last updated: {new Date().toLocaleString()}
                </Text>
              )}
            </View>
          ) : (
            <View style={styles.sharingInactive}>
              <Text style={styles.privacyText}>
                🔒 Your location is private and not shared
              </Text>
              <Text style={styles.privacySubtext}>
                Enable sharing to let other participants see your location on the map
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    marginVertical: 8,
    
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginLeft: 8,
  },
  loadingText: {
    fontSize: 14,
    color: '#8E8E93',
    marginLeft: 8,
  },
  details: {
    marginTop: 8,
  },
  sharingActive: {
    backgroundColor: '#F0F9FF',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#34C759',
  },
  sharingText: {
    fontSize: 14,
    color: '#1D1D1F',
    fontWeight: '500',
  },
  locationText: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 4,
  },
  sharingInactive: {
    backgroundColor: '#F8F9FA',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#8E8E93',
  },
  privacyText: {
    fontSize: 14,
    color: '#1D1D1F',
    fontWeight: '500',
  },
  privacySubtext: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 4,
  },
});

export default LocationSharingToggle;
