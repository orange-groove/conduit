import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { locationService } from '../../services/location';
import { useAuth } from '../../contexts/AuthContext';
import LocationSharingToggle from '../../components/LocationSharingToggle';

const LocationSettingsScreen: React.FC = () => {
  const [isTracking, setIsTracking] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [currentLocation, setCurrentLocation] = useState<any>(null);
  const [hasBackgroundPermission, setHasBackgroundPermission] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    loadLocationStatus();
  }, []);

  const loadLocationStatus = async () => {
    try {
      setIsLoading(true);
      
      const trackingStatus = locationService.isLocationTrackingActive();
      const location = await locationService.getCurrentUserLocation();
      const backgroundPermission = await locationService.hasBackgroundLocationPermission();
      
      setIsTracking(trackingStatus);
      setCurrentLocation(location);
      setHasBackgroundPermission(backgroundPermission);
    } catch (error) {
      console.error('Error loading location status:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartTracking = async () => {
    try {
      setIsLoading(true);
      const success = await locationService.startLocationTracking();
      if (success) {
        setIsTracking(true);
        Alert.alert('Success', 'Location tracking started successfully');
      } else {
        Alert.alert('Error', 'Failed to start location tracking');
      }
    } catch (error) {
      console.error('Error starting location tracking:', error);
      Alert.alert('Error', 'Failed to start location tracking');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStopTracking = async () => {
    Alert.alert(
      'Stop Location Tracking',
      'This will stop sharing your location with event participants. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Stop',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsLoading(true);
              await locationService.stopLocationTracking();
              await locationService.setLocationSharing(false);
              setIsTracking(false);
              setCurrentLocation(null);
            } catch (error) {
              console.error('Error stopping location tracking:', error);
              Alert.alert('Error', 'Failed to stop location tracking');
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleRequestBackgroundPermission = async () => {
    try {
      const hasPermission = await locationService.requestLocationPermission();
      if (hasPermission) {
        const backgroundPermission = await locationService.hasBackgroundLocationPermission();
        setHasBackgroundPermission(backgroundPermission);
        
        if (backgroundPermission) {
          Alert.alert('Success', 'Background location permission granted');
        } else {
          Alert.alert(
            'Permission Required',
            'Background location permission is required for location tracking when the app is closed. Please enable it in your device settings.',
            [
              { text: 'OK' },
              { text: 'Open Settings', onPress: () => {
                // This would open device settings in a real app
                console.log('Opening device settings...');
              }}
            ]
          );
        }
      }
    } catch (error) {
      console.error('Error requesting background permission:', error);
      Alert.alert('Error', 'Failed to request background permission');
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading location settings...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Location Settings</Text>
          <Text style={styles.subtitle}>
            Manage your location tracking and sharing preferences
          </Text>
        </View>

        {/* Current Location Status */}
        {currentLocation && (
          <View style={styles.locationCard}>
            <View style={styles.locationHeader}>
              <Ionicons name="location" size={20} color="#007AFF" />
              <Text style={styles.locationTitle}>Current Location</Text>
            </View>
            <View style={styles.locationDetails}>
              <Text style={styles.locationText}>
                📍 {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
              </Text>
              {currentLocation.accuracy && (
                <Text style={styles.accuracyText}>
                  Accuracy: {Math.round(currentLocation.accuracy)}m
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Location Tracking Status */}
        <View style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <Ionicons 
              name={isTracking ? "radio-button-on" : "radio-button-off"} 
              size={20} 
              color={isTracking ? "#34C759" : "#8E8E93"} 
            />
            <Text style={styles.statusTitle}>
              Location Tracking: {isTracking ? 'Active' : 'Inactive'}
            </Text>
          </View>
          
          <Text style={styles.statusDescription}>
            {isTracking 
              ? 'Your location is being tracked and updated regularly'
              : 'Location tracking is disabled. Enable to share your location with event participants.'
            }
          </Text>

          <View style={styles.actionButtons}>
            {isTracking ? (
              <TouchableOpacity 
                style={[styles.button, styles.stopButton]}
                onPress={handleStopTracking}
                disabled={isLoading}
              >
                <Ionicons name="stop" size={16} color="#FFFFFF" />
                <Text style={styles.buttonText}>Stop Tracking</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity 
                style={[styles.button, styles.startButton]}
                onPress={handleStartTracking}
                disabled={isLoading}
              >
                <Ionicons name="play" size={16} color="#FFFFFF" />
                <Text style={styles.buttonText}>Start Tracking</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Location Sharing Toggle */}
        <LocationSharingToggle 
          onSharingChange={(isSharing) => {
            console.log('Location sharing changed:', isSharing);
          }}
          showDetails={true}
        />

        {/* Background Permission Status */}
        <View style={styles.permissionCard}>
          <View style={styles.permissionHeader}>
            <Ionicons 
              name={hasBackgroundPermission ? "checkmark-circle" : "warning"} 
              size={20} 
              color={hasBackgroundPermission ? "#34C759" : "#FF9500"} 
            />
            <Text style={styles.permissionTitle}>
              Background Location: {hasBackgroundPermission ? 'Enabled' : 'Disabled'}
            </Text>
          </View>
          
          <Text style={styles.permissionDescription}>
            {hasBackgroundPermission 
              ? 'Location tracking continues when the app is closed'
              : 'Background location permission is required for full functionality'
            }
          </Text>

          {!hasBackgroundPermission && (
            <TouchableOpacity 
              style={[styles.button, styles.permissionButton]}
              onPress={handleRequestBackgroundPermission}
            >
              <Ionicons name="settings" size={16} color="#FFFFFF" />
              <Text style={styles.buttonText}>Request Permission</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Privacy Information */}
        <View style={styles.privacyCard}>
          <View style={styles.privacyHeader}>
            <Ionicons name="shield-checkmark" size={20} color="#007AFF" />
            <Text style={styles.privacyTitle}>Privacy & Data</Text>
          </View>
          
          <Text style={styles.privacyText}>
            • Your location is only shared with event participants when you enable sharing
          </Text>
          <Text style={styles.privacyText}>
            • Location data is stored securely and not shared with third parties
          </Text>
          <Text style={styles.privacyText}>
            • You can stop sharing your location at any time
          </Text>
          <Text style={styles.privacyText}>
            • Location data is automatically cleaned up after events end
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#8E8E93',
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1D1D1F',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#8E8E93',
    lineHeight: 22,
  },
  locationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  locationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginLeft: 8,
  },
  locationDetails: {
    marginTop: 8,
  },
  locationText: {
    fontSize: 14,
    color: '#1D1D1F',
    fontFamily: 'monospace',
  },
  accuracyText: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 4,
  },
  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginLeft: 8,
  },
  statusDescription: {
    fontSize: 14,
    color: '#8E8E93',
    lineHeight: 20,
    marginBottom: 16,
  },
  actionButtons: {
    flexDirection: 'row',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginRight: 12,
  },
  startButton: {
    backgroundColor: '#34C759',
  },
  stopButton: {
    backgroundColor: '#FF3B30',
  },
  permissionButton: {
    backgroundColor: '#007AFF',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  permissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  permissionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  permissionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginLeft: 8,
  },
  permissionDescription: {
    fontSize: 14,
    color: '#8E8E93',
    lineHeight: 20,
    marginBottom: 16,
  },
  privacyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  privacyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  privacyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1D1D1F',
    marginLeft: 8,
  },
  privacyText: {
    fontSize: 14,
    color: '#8E8E93',
    lineHeight: 20,
    marginBottom: 8,
  },
});

export default LocationSettingsScreen;
