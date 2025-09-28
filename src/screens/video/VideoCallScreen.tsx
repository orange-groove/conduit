import React, { useState, useEffect } from 'react';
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
import { videoCallManager, RemoteParticipant } from '../../services/VideoCallManager';
import { SafeAreaView } from 'react-native-safe-area-context';

type VideoCallScreenRouteProp = RouteProp<RootStackParamList, 'VideoCall'>;

const { width, height } = Dimensions.get('window');

const VideoCallScreen: React.FC = () => {
  const [call, setCall] = useState<VideoCall | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [localStream, setLocalStream] = useState<any>(null);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, RemoteParticipant>>(new Map());
  const [connectionState, setConnectionState] = useState('disconnected');
  const [participantUsers, setParticipantUsers] = useState<Map<string, any>>(new Map());
  
  const route = useRoute<VideoCallScreenRouteProp>();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { callId } = route.params;

  // Fetch user information for a participant
  const fetchParticipantUser = async (userId: string) => {
    try {
      const userData = await apiClient.getUserById(userId);
      console.log('👤 Fetched user data for', userId, ':', JSON.stringify(userData, null, 2));
      setParticipantUsers(prev => {
        const newMap = new Map(prev);
        newMap.set(userId, userData);
        return newMap;
      });
    } catch (error) {
      console.error('❌ Error fetching participant user:', error);
    }
  };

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
      
      // Set up VideoCallManager event handlers
      videoCallManager.onLocalStream = (stream) => {
        console.log('📺 Local stream received');
        setLocalStream(stream);
      };
      
      videoCallManager.onRemoteStream = (userId, stream) => {
        console.log('📺 Remote stream received from:', userId);
        setRemoteStreams(prev => {
          const newMap = new Map(prev);
          newMap.set(userId, {
            userId,
            stream,
            isMuted: false,
            isVideoEnabled: true,
          });
          return newMap;
        });
      };
      
      videoCallManager.onRemoteStreamRemoved = (userId) => {
        console.log('📺 Remote stream removed for:', userId);
        setRemoteStreams(prev => {
          const newMap = new Map(prev);
          newMap.delete(userId);
          return newMap;
        });
      };
      
        videoCallManager.onParticipantJoined = (userId) => {
          console.log('👤 Participant joined:', userId);
          console.log('👤 About to fetch user data for participant:', userId);
          // Fetch user information for the new participant
          fetchParticipantUser(userId);
        };
      
      videoCallManager.onParticipantLeft = (userId) => {
        console.log('👤 Participant left:', userId);
        // Clean up participant user data
        setParticipantUsers(prev => {
          const newMap = new Map(prev);
          newMap.delete(userId);
          return newMap;
        });
      };
      
      videoCallManager.onConnectionStateChange = (userId, state) => {
        console.log('🔗 Connection state changed for', userId, ':', state);
        if (state === 'connected') {
          setConnectionState('connected');
        }
      };
      
      videoCallManager.onError = (error) => {
        console.error('❌ VideoCallManager error:', error);
        Alert.alert('Video Call Error', error.message);
      };
      
      // Initialize the video call
      // Construct WebSocket URL directly to avoid import issues
      const baseUrl = 'http://10.0.0.86:8000/api/v1';
      const websocketUrl = baseUrl.replace('https://', 'wss://').replace('http://', 'ws://') + `/video/ws/${callId}/${user?.id}`;
      console.log('🔌 WebSocket URL:', websocketUrl);
      
      await videoCallManager.initializeCall({
        callId,
        userId: user?.id || '',
        websocketUrl,
      });
      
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
      
      // Always try to join the call - the backend will handle duplicate joins
      console.log('📞 Joining video call...');
      try {
        await apiClient.joinVideoCall(callId);
        console.log('✅ Successfully joined video call');
        
        // Reload the call data to get updated participants list
        const updatedCallData = await apiClient.getVideoCall(callId);
        setCall(updatedCallData);
      } catch (joinError) {
        console.log('⚠️ Join call failed, but continuing with existing call data:', joinError);
        // Continue with the existing call data even if join fails
      }
    } catch (error) {
      console.error('❌ Error loading video call:', error);
      console.error('❌ Error details:', JSON.stringify(error, null, 2));
      
      if ((error as any)?.status === 403 || (error as any)?.message?.includes('Access denied')) {
        Alert.alert('Access Denied', 'You are not a participant in this video call. Please make sure you are part of the event.');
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

  const handleRemoveParticipant = async (participantId: string) => {
    try {
      // Show confirmation dialog
      Alert.alert(
        'Remove Participant',
        'Are you sure you want to remove this participant from the call?',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: async () => {
              try {
                // Remove from backend
                await apiClient.removeParticipant(callId, participantId);
                
                // Remove from local state
                videoCallManager.removeParticipant(participantId);
                
                // Remove from UI state
                setRemoteStreams(prev => {
                  const newMap = new Map(prev);
                  newMap.delete(participantId);
                  return newMap;
                });
                
                setParticipantUsers(prev => {
                  const newMap = new Map(prev);
                  newMap.delete(participantId);
                  return newMap;
                });
                
                console.log(`✅ Participant ${participantId} removed successfully`);
              } catch (error) {
                console.error('❌ Error removing participant:', error);
                Alert.alert('Error', 'Failed to remove participant');
              }
            },
          },
        ]
      );
    } catch (error) {
      console.error('❌ Error showing remove dialog:', error);
    }
  };

  const toggleMute = () => {
    videoCallManager.toggleMute();
    setIsMuted(!isMuted);
    console.log('🔇 Mute toggled:', !isMuted);
  };

  const toggleVideo = () => {
    videoCallManager.toggleVideo();
    setIsVideoEnabled(!isVideoEnabled);
    console.log('📹 Video toggled:', !isVideoEnabled);
  };

  const cleanup = async () => {
    try {
      await videoCallManager.leaveCall();
      setLocalStream(null);
      setRemoteStreams(new Map());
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
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000000' }} edges={['top']}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Connecting...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#000000' }} edges={['top']}>
      <View style={styles.container}>
      {/* Video Grid - Real WebRTC video streams */}
      <View style={styles.videoContainer}>
        {/* Remote Videos */}
        <View style={styles.remoteVideosContainer}>
          {Array.from(remoteStreams.values()).map((participant) => (
            <View key={participant.userId} style={styles.remoteVideo}>
              <RTCView
                style={styles.remoteVideoStream}
                streamURL={participant.stream.toURL()}
                mirror={false}
                objectFit="cover"
              />
              <View style={styles.participantInfo}>
                <Text style={styles.participantName}>
                  {participantUsers.get(participant.userId)?.full_name || 
                   participantUsers.get(participant.userId)?.email || 
                   `User ${participant.userId.slice(0, 8)}`}
                </Text>
                {participant.isMuted && <Text style={styles.muteIndicator}>🔇</Text>}
                {!participant.isVideoEnabled && <Text style={styles.videoOffIndicator}>📵</Text>}
              </View>
              
              {/* Remove button for event owner */}
              {call?.creator_id === user?.id && participant.userId !== user?.id && (
                <TouchableOpacity
                  style={styles.removeButton}
                  onPress={() => handleRemoveParticipant(participant.userId)}
                >
                  <Text style={styles.removeButtonText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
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
    </SafeAreaView>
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
  signalingNotice: {
    fontSize: 12,
    color: '#FF9500',
    textAlign: 'center',
    marginTop: 8,
    fontStyle: 'italic',
  },
  remoteVideosContainer: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
  },
  participantInfo: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  participantName: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '500',
  },
  muteIndicator: {
    fontSize: 12,
    color: '#FF3B30',
  },
  videoOffIndicator: {
    fontSize: 12,
    color: '#8E8E93',
  },
  removeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 59, 48, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  removeButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
});

export default VideoCallScreen;
