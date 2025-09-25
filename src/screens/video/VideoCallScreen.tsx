import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Dimensions,
} from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { useRoute, useNavigation } from '@react-navigation/native';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../../navigation/AppNavigator';
import { VideoCall } from '../../types';
import { apiClient } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { webrtcService } from '../../services/webrtc';

type VideoCallScreenRouteProp = RouteProp<RootStackParamList, 'VideoCall'>;

const { width, height } = Dimensions.get('window');

const VideoCallScreen: React.FC = () => {
  const [call, setCall] = useState<VideoCall | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStream, setRemoteStream] = useState<any>(null);
  const [connectionState, setConnectionState] = useState('disconnected');
  
  const route = useRoute<VideoCallScreenRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { callId } = route.params;

  useEffect(() => {
    initializeVideoCall();
    
    // Start call duration timer
    const interval = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);

    return () => {
      clearInterval(interval);
      cleanup();
    };
  }, [callId]);

  const initializeVideoCall = async () => {
    try {
      setIsLoading(true);
      console.log('🎥 VideoCallScreen: Starting video call initialization...');
      
      // Load call data
      await loadCall();
      
      // Initialize WebRTC
      console.log('🎥 Initializing video call...');
      try {
        const stream = await webrtcService.initializeLocalStream();
        setLocalStream(stream);
        console.log('✅ Local stream initialized');
      } catch (webrtcError) {
        console.error('❌ WebRTC initialization failed:', webrtcError);
        throw new Error(`Camera/microphone access denied or not available: ${webrtcError instanceof Error ? webrtcError.message : 'Unknown error'}`);
      }
      
      // Set up WebRTC event handlers
      webrtcService.onConnectionStateChange = (state) => {
        console.log('🔗 Connection state changed:', state);
        setConnectionState(state);
      };
      
      // Create peer connection
      console.log('🔗 Creating peer connection...');
      await webrtcService.createPeerConnection();
      console.log('✅ Peer connection created');
      
      console.log('✅ Video call initialized successfully');
    } catch (error) {
      console.error('❌ Error initializing video call:', error);
      console.error('❌ Error details:', JSON.stringify(error, null, 2));
      Alert.alert('Error', `Failed to initialize video call: ${error instanceof Error ? error.message : 'Unknown error'}. Please check camera and microphone permissions.`);
      navigation.goBack();
    } finally {
      setIsLoading(false);
    }
  };

  const loadCall = async () => {
    try {
      console.log('📞 Loading video call data for callId:', callId);
      const callData = await apiClient.getVideoCall(callId);
      console.log('📞 Video call data loaded:', callData);
      
      // Check if this is placeholder data from the backend
      if (callData.creator_id === user?.id && callData.participants.length === 1 && callData.participants[0] === user?.id) {
        console.log('⚠️ Backend returned placeholder data - video call database not fully implemented');
        // For now, we'll work with the placeholder data
      }
      
      setCall(callData);
      
      // Join the call if not already a participant
      if (!callData.participants.includes(user?.id || '')) {
        console.log('📞 Joining video call...');
        await apiClient.joinVideoCall(callId);
        console.log('✅ Successfully joined video call');
      } else {
        console.log('📞 Already a participant in this call');
      }
    } catch (error) {
      console.error('❌ Error loading video call:', error);
      console.error('❌ Error details:', JSON.stringify(error, null, 2));
      
      // Check if it's a 404 (endpoint not found) or other specific errors
      if ((error as any)?.status === 404) {
        Alert.alert('Video Call Not Available', 'Video calling is not yet implemented on the backend. This feature will be available soon.');
      } else if ((error as any)?.status === 401) {
        Alert.alert('Authentication Error', 'Please log in again to use video calling.');
      } else {
        Alert.alert('Error', `Failed to load video call: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
      navigation.goBack();
    } finally {
      setIsLoading(false);
    }
  };

  const handleEndCall = async () => {
    try {
      if (call?.creator_id === user?.id) {
        await apiClient.endVideoCall(callId);
      } else {
        await apiClient.leaveVideoCall(callId);
      }
      navigation.goBack();
    } catch (error) {
      Alert.alert('Error', 'Failed to end call');
    }
  };

  const toggleMute = () => {
    const newMuteState = webrtcService.toggleAudio();
    setIsMuted(!newMuteState);
  };

  const toggleVideo = () => {
    const newVideoState = webrtcService.toggleVideo();
    setIsVideoEnabled(newVideoState);
  };

  const cleanup = async () => {
    try {
      await webrtcService.cleanup();
      setLocalStream(null);
      setRemoteStream(null);
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  if (isLoading || !call) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Connecting...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Video Grid - Real WebRTC video streams */}
      <View style={styles.videoContainer}>
        {/* Remote Video */}
        <View style={styles.remoteVideo}>
          {remoteStream ? (
            <RTCView
              style={styles.remoteVideoStream}
              streamURL={remoteStream.toURL()}
              mirror={false}
              objectFit="cover"
            />
          ) : (
            <View style={styles.videoPlaceholder}>
              <Text style={styles.videoPlaceholderText}>
                Waiting for remote video...
              </Text>
              <Text style={styles.participantCount}>
                {call.participants.length} participant{call.participants.length !== 1 ? 's' : ''}
              </Text>
            </View>
          )}
        </View>
        
        {/* Local Video */}
        <View style={styles.localVideo}>
          {localStream && isVideoEnabled ? (
            <RTCView
              style={styles.localVideoStream}
              streamURL={localStream.toURL()}
              mirror={true}
              objectFit="cover"
            />
          ) : (
            <View style={[styles.videoPlaceholder, styles.localVideoPlaceholder]}>
              <Text style={styles.videoPlaceholderText}>
                {isVideoEnabled ? 'Your Video' : 'Video Off'}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Call Info */}
      <View style={styles.callInfo}>
        <Text style={styles.callTitle}>
          {call.is_group_call ? 'Group Call' : 'Video Call'}
        </Text>
        <Text style={styles.callDuration}>
          {formatDuration(callDuration)}
        </Text>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.controlButton, isMuted && styles.controlButtonActive]}
          onPress={toggleMute}
        >
          <Text style={styles.controlButtonText}>
            {isMuted ? '🔇' : '🎤'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, !isVideoEnabled && styles.controlButtonActive]}
          onPress={toggleVideo}
        >
          <Text style={styles.controlButtonText}>
            {isVideoEnabled ? '📹' : '📵'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, styles.endCallButton]}
          onPress={handleEndCall}
        >
          <Text style={styles.controlButtonText}>📞</Text>
        </TouchableOpacity>
      </View>

      {/* Additional Controls */}
      <View style={styles.additionalControls}>
        <TouchableOpacity style={styles.additionalButton}>
          <Text style={styles.additionalButtonText}>💬 Chat</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.additionalButton}>
          <Text style={styles.additionalButtonText}>📱 Share</Text>
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.additionalButton}>
          <Text style={styles.additionalButtonText}>👥 Participants</Text>
        </TouchableOpacity>
      </View>

      {/* Connection Status */}
      <View style={styles.statusBar}>
        <View style={styles.connectionIndicator}>
          <View style={[
            styles.connectionDot, 
            { backgroundColor: connectionState === 'connected' ? '#34C759' : '#FF3B30' }
          ]} />
          <Text style={styles.connectionText}>
            {connectionState === 'connected' ? 'Connected' : 
             connectionState === 'connecting' ? 'Connecting...' : 'Disconnected'}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000',
  },
  loadingText: {
    fontSize: 18,
    color: '#FFFFFF',
  },
  videoContainer: {
    flex: 1,
    position: 'relative',
  },
  remoteVideo: {
    flex: 1,
    backgroundColor: '#1C1C1E',
  },
  localVideo: {
    position: 'absolute',
    top: 50,
    right: 20,
    width: 120,
    height: 160,
    backgroundColor: '#2C2C2E',
    borderRadius: 12,
    overflow: 'hidden',
  },
  videoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1C1C1E',
  },
  localVideoPlaceholder: {
    backgroundColor: '#2C2C2E',
  },
  remoteVideoStream: {
    flex: 1,
    backgroundColor: '#1C1C1E',
  },
  localVideoStream: {
    flex: 1,
    backgroundColor: '#2C2C2E',
  },
  videoPlaceholderText: {
    fontSize: 14,
    color: '#FFFFFF',
    marginBottom: 8,
  },
  participantCount: {
    fontSize: 12,
    color: '#8E8E93',
  },
  callInfo: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  callTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  callDuration: {
    fontSize: 16,
    color: '#8E8E93',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingBottom: 20,
    gap: 30,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#2C2C2E',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlButtonActive: {
    backgroundColor: '#FF3B30',
  },
  endCallButton: {
    backgroundColor: '#FF3B30',
  },
  controlButtonText: {
    fontSize: 24,
  },
  additionalControls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 40,
    paddingBottom: 30,
  },
  additionalButton: {
    backgroundColor: '#2C2C2E',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  additionalButtonText: {
    fontSize: 12,
    color: '#FFFFFF',
  },
  statusBar: {
    position: 'absolute',
    top: 50,
    left: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  connectionIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  connectionText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '500',
  },
});

export default VideoCallScreen;
