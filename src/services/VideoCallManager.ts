import {
  RTCPeerConnection,
  RTCView,
  mediaDevices,
  MediaStream,
  MediaStreamTrack,
} from 'react-native-webrtc';
import { Platform, PermissionsAndroid } from 'react-native';

export interface VideoCallManagerConfig {
  callId: string;
  userId: string;
  websocketUrl: string;
}

export interface RemoteParticipant {
  userId: string;
  stream: MediaStream;
  isMuted: boolean;
  isVideoEnabled: boolean;
}

export class VideoCallManager {
  private localStream: MediaStream | null = null;
  private remoteStreams = new Map<string, RemoteParticipant>();
  private peerConnections = new Map<string, RTCPeerConnection>();
  private websocket: WebSocket | null = null;
  private callId: string | null = null;
  private userId: string | null = null;
  private participants = new Set<string>();
  private isMuted = false;
  private isVideoEnabled = true;
  private reconnectAttempts = new Map<string, number>();
  private maxReconnectAttempts = 3;
  private reconnectTimeouts = new Map<string, NodeJS.Timeout>();

  // Event handlers
  onLocalStream?: (stream: MediaStream) => void;
  onRemoteStream?: (userId: string, stream: MediaStream) => void;
  onRemoteStreamRemoved?: (userId: string) => void;
  onParticipantJoined?: (userId: string) => void;
  onParticipantLeft?: (userId: string) => void;
  onConnectionStateChange?: (userId: string, state: string) => void;
  onError?: (error: Error) => void;

  constructor() {
    // VideoCallManager initialized
  }

  private async requestPermissions(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        const cameraPermission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
          {
            title: 'Camera Permission',
            message: 'Conduit needs camera access for video calls',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        
        const microphonePermission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          {
            title: 'Microphone Permission',
            message: 'Conduit needs microphone access for video calls',
            buttonNeutral: 'Ask Me Later',
            buttonNegative: 'Cancel',
            buttonPositive: 'OK',
          }
        );
        
        return cameraPermission === PermissionsAndroid.RESULTS.GRANTED && 
               microphonePermission === PermissionsAndroid.RESULTS.GRANTED;
      }
      
      // For iOS, we don't need to pre-request permissions
      // The system will show the permission dialog when getUserMedia is called
      // if the NSMicrophoneUsageDescription is properly set in Info.plist
      return true;
    } catch (error) {
      console.error('❌ Error requesting permissions:', error);
      return false;
    }
  }

  async initializeCall(config: VideoCallManagerConfig): Promise<void> {
    try {
      console.log('🎥 Initializing video call:', config);
      this.callId = config.callId;
      this.userId = config.userId;

      // Request permissions first
      console.log('🔐 Requesting camera and microphone permissions...');
      const hasPermissions = await this.requestPermissions();
      
      if (!hasPermissions) {
        throw new Error('Camera and microphone permissions are required for video calls');
      }

      // Get user media
      console.log('🎥 Requesting camera and microphone access...');
      try {
        this.localStream = await mediaDevices.getUserMedia({
          video: {
            width: { min: 640, ideal: 1280, max: 1920 },
            height: { min: 480, ideal: 720, max: 1080 },
            frameRate: { min: 15, ideal: 30, max: 30 },
            facingMode: 'user',
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (mediaError) {
        console.error('❌ Media access error:', mediaError);
        if (mediaError instanceof Error && mediaError.name === 'NotAllowedError') {
          throw new Error('Camera and microphone permissions are required for video calls. Please enable them in Settings.');
        }
        throw mediaError;
      }

      this.onLocalStream?.(this.localStream);

      // Connect to WebSocket for signaling
      this.connectWebSocket(config.websocketUrl);

    } catch (error) {
      console.error('❌ Error initializing video call:', error);
      
      // Handle specific permission errors
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError' || error.message.includes('permission')) {
          console.error('❌ Camera/microphone permission denied');
          this.onError?.(new Error('Camera and microphone permissions are required for video calls. Please enable them in Settings.'));
        } else if (error.name === 'NotFoundError') {
          console.error('❌ Camera/microphone not found');
          this.onError?.(new Error('Camera or microphone not found. Please check your device.'));
        } else if (error.message.includes('permissions are required')) {
          this.onError?.(error);
        } else {
          console.error('❌ Unknown error:', error.message);
          this.onError?.(new Error(`Video call initialization failed: ${error.message}`));
        }
      } else {
        this.onError?.(new Error('Video call initialization failed'));
      }
      throw error;
    }
  }

  private connectWebSocket(websocketUrl: string): void {
    try {
      this.websocket = new WebSocket(websocketUrl);

      this.websocket.onopen = () => {
        this.sendSignalingMessage({
          type: 'user_joined',
          user_id: this.userId,
          call_id: this.callId,
        });
      };

      this.websocket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          console.log('📨 WebSocket message received:', message.type, 'from:', message.from_user || message.user_id);
          this.handleSignalingMessage(message);
        } catch (error) {
          console.error('❌ Error parsing WebSocket message:', error);
        }
      };

      this.websocket.onclose = () => {
        // WebSocket disconnected
      };

      this.websocket.onerror = (error) => {
        console.error('❌ WebSocket error:', error);
        this.onError?.(new Error('WebSocket connection failed'));
      };
    } catch (error) {
      console.error('❌ Error connecting to WebSocket:', error);
      this.onError?.(error as Error);
    }
  }

  private handleSignalingMessage(message: any): void {

    switch (message.type) {
      case 'user_joined':
        this.handleUserJoined(message);
        break;
      case 'user_left':
        this.handleUserLeft(message);
        break;
      case 'offer':
        this.handleOffer(message);
        break;
      case 'answer':
        this.handleAnswer(message);
        break;
      case 'ice_candidate':
        this.handleIceCandidate(message);
        break;
      case 'mute':
      case 'unmute':
        this.handleMuteToggle(message);
        break;
      case 'video_toggle':
        this.handleVideoToggle(message);
        break;
      case 'call_ended':
        this.handleCallEnded(message);
        break;
      case 'user_removed':
        this.handleUserRemoved(message);
        break;
      default:
        // Unknown signaling message type
    }
  }

  private handleUserJoined(message: any): void {
    const { user_id } = message;
    
    if (user_id !== this.userId) {
      this.participants.add(user_id);
      this.onParticipantJoined?.(user_id);
      this.createPeerConnection(user_id);
    }
  }

  private handleUserLeft(message: any): void {
    const { user_id } = message;
    
    this.participants.delete(user_id);
    this.onParticipantLeft?.(user_id);
    this.closePeerConnection(user_id);
  }

  private createPeerConnection(userId: string): void {
    if (this.peerConnections.has(userId)) {
      return;
    }

    const configuration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    };

    const peerConnection = new RTCPeerConnection(configuration);

    // Add local stream tracks
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, this.localStream!);
      });
    }

    // Handle remote stream using addEventListener
    peerConnection.addEventListener('track', (event: any) => {
      console.log('📺 Received remote stream from:', userId);
      console.log('📺 Event streams:', event.streams);
      console.log('📺 Event tracks:', event.tracks);
      const remoteStream = event.streams[0];
      
      if (remoteStream) {
        console.log('📺 Setting remote stream for user:', userId);
        this.remoteStreams.set(userId, {
          userId,
          stream: remoteStream,
          isMuted: false,
          isVideoEnabled: true,
        });
        
        this.onRemoteStream?.(userId, remoteStream);
      } else {
        console.log('❌ No remote stream found in event');
      }
    });

    // Handle ICE candidates
    peerConnection.addEventListener('icecandidate', (event: any) => {
      if (event.candidate) {
        this.sendSignalingMessage({
          type: 'ice_candidate',
          candidate: event.candidate,
          target_user: userId,
        });
      }
    });

    // Handle connection state changes
    peerConnection.addEventListener('connectionstatechange', () => {
      const state = peerConnection.connectionState;
      console.log(`🔗 Connection state with ${userId}:`, state);
      console.log(`🔗 ICE connection state:`, peerConnection.iceConnectionState);
      console.log(`🔗 ICE gathering state:`, peerConnection.iceGatheringState);
      this.onConnectionStateChange?.(userId, state);
      
      if (state === 'failed') {
        console.log(`❌ Connection failed with ${userId}, attempting reconnection...`);
        this.scheduleReconnect(userId);
      } else if (state === 'connected') {
        console.log(`✅ Connection established with ${userId}`);
        // Clear any pending reconnection attempts
        this.clearReconnectAttempt(userId);
      }
    });

    this.peerConnections.set(userId, peerConnection);

    // Add to participants and trigger join event if not already present
    if (!this.participants.has(userId)) {
      console.log('👤 Adding new participant to call:', userId);
      this.participants.add(userId);
      this.onParticipantJoined?.(userId);
    } else {
      console.log('👤 Participant already exists:', userId);
    }

    // Determine who should initiate the connection
    if (this.shouldInitiateConnection(userId)) {
      this.createOffer(userId);
    }
  }

  private shouldInitiateConnection(userId: string): boolean {
    // Simple rule: user with smaller ID initiates
    return (this.userId || '') < userId;
  }

  private async createOffer(userId: string): Promise<void> {
    const peerConnection = this.peerConnections.get(userId);
    if (!peerConnection) {
      console.error('❌ No peer connection found for:', userId);
      return;
    }

    try {
      console.log('📤 Creating offer for:', userId);
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      this.sendSignalingMessage({
        type: 'offer',
        offer: offer,
        target_user: userId,
      });
    } catch (error) {
      console.error('❌ Error creating offer:', error);
      this.onError?.(error as Error);
    }
  }

  private async handleOffer(message: any): Promise<void> {
    const { from_user, offer } = message;
    console.log('📥 Handling offer from:', from_user);

    let peerConnection = this.peerConnections.get(from_user);
    if (!peerConnection) {
      this.createPeerConnection(from_user);
      peerConnection = this.peerConnections.get(from_user);
    }

    if (!peerConnection) {
      console.error('❌ Failed to create peer connection for:', from_user);
      return;
    }

    try {
      await peerConnection.setRemoteDescription(offer);
      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      this.sendSignalingMessage({
        type: 'answer',
        answer: answer,
        target_user: from_user,
      });
    } catch (error) {
      console.error('❌ Error handling offer:', error);
      this.onError?.(error as Error);
    }
  }

  private async handleAnswer(message: any): Promise<void> {
    const { from_user, answer } = message;
    console.log('📥 Handling answer from:', from_user);

    const peerConnection = this.peerConnections.get(from_user);
    if (peerConnection) {
      try {
        await peerConnection.setRemoteDescription(answer);
      } catch (error) {
        console.error('❌ Error handling answer:', error);
        this.onError?.(error as Error);
      }
    }
  }

  private async handleIceCandidate(message: any): Promise<void> {
    const { from_user, candidate } = message;

    const peerConnection = this.peerConnections.get(from_user);
    
    // If this is a new participant (no peer connection exists), create one and trigger join
    if (!peerConnection) {
      // Add to participants and trigger join event
      this.participants.add(from_user);
      this.onParticipantJoined?.(from_user);
      
      // Create peer connection
      await this.createPeerConnection(from_user);
      
      // Get the newly created peer connection
      const newPeerConnection = this.peerConnections.get(from_user);
      if (newPeerConnection) {
        try {
          await newPeerConnection.addIceCandidate(candidate);
        } catch (error) {
          console.error('❌ Error adding ICE candidate to new peer connection:', error);
        }
      }
      return;
    }
    
    try {
      await peerConnection.addIceCandidate(candidate);
    } catch (error) {
      console.error('❌ Error adding ICE candidate:', error);
      this.onError?.(error as Error);
    }
  }

  private handleMuteToggle(message: any): void {
    const { user_id, muted } = message;
    
    const participant = this.remoteStreams.get(user_id);
    if (participant) {
      participant.isMuted = muted;
    }
  }

  private handleVideoToggle(message: any): void {
    const { user_id, video_enabled } = message;
    
    const participant = this.remoteStreams.get(user_id);
    if (participant) {
      participant.isVideoEnabled = video_enabled;
    }
  }

  private handleCallEnded(message: any): void {
    this.leaveCall();
  }

  private handleUserRemoved(message: any): void {
    const { user_id } = message;
    console.log(`👋 User removed from call: ${user_id}`);
    
    // Close peer connection
    this.closePeerConnection(user_id);
    
    // Remove from participants
    this.participants.delete(user_id);
    
    // Trigger participant left event
    this.onParticipantLeft?.(user_id);
  }

  private sendSignalingMessage(message: any): void {
    if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
      this.websocket.send(JSON.stringify(message));
    }
  }

  private scheduleReconnect(userId: string): void {
    const attempts = this.reconnectAttempts.get(userId) || 0;
    
    if (attempts >= this.maxReconnectAttempts) {
      console.log(`❌ Max reconnection attempts reached for ${userId}`);
      this.onError?.(new Error(`Failed to connect to ${userId} after ${this.maxReconnectAttempts} attempts`));
      return;
    }
    
    // Clear any existing timeout
    this.clearReconnectAttempt(userId);
    
    // Calculate delay (exponential backoff: 1s, 2s, 4s)
    const delay = Math.pow(2, attempts) * 1000;
    console.log(`🔄 Scheduling reconnection to ${userId} in ${delay}ms (attempt ${attempts + 1}/${this.maxReconnectAttempts})`);
    
    const timeout = setTimeout(() => {
      this.performReconnect(userId);
    }, delay);
    
    this.reconnectTimeouts.set(userId, timeout);
  }
  
  private async performReconnect(userId: string): Promise<void> {
    const attempts = this.reconnectAttempts.get(userId) || 0;
    this.reconnectAttempts.set(userId, attempts + 1);
    
    console.log(`🔄 Reconnecting to ${userId} (attempt ${attempts + 1}/${this.maxReconnectAttempts})`);
    
    // Close existing connection
    this.closePeerConnection(userId);
    
    // Wait a moment before creating new connection
    setTimeout(() => {
      this.createPeerConnection(userId);
      
      // If we're the initiator, try to create an offer
      if (this.shouldInitiateConnection(userId)) {
        setTimeout(() => {
          this.createOffer(userId);
        }, 500);
      }
    }, 1000);
  }
  
  private clearReconnectAttempt(userId: string): void {
    const timeout = this.reconnectTimeouts.get(userId);
    if (timeout) {
      clearTimeout(timeout);
      this.reconnectTimeouts.delete(userId);
    }
    this.reconnectAttempts.delete(userId);
  }

  private closePeerConnection(userId: string): void {
    const peerConnection = this.peerConnections.get(userId);
    if (peerConnection) {
      peerConnection.close();
      this.peerConnections.delete(userId);
    }
    
    this.remoteStreams.delete(userId);
    this.onRemoteStreamRemoved?.(userId);
  }

  // Public methods
  toggleMute(): void {
    this.isMuted = !this.isMuted;
    
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach(track => {
        track.enabled = !this.isMuted;
      });
    }
    
    this.sendSignalingMessage({
      type: this.isMuted ? 'mute' : 'unmute',
      user_id: this.userId,
    });
  }

  toggleVideo(): void {
    this.isVideoEnabled = !this.isVideoEnabled;
    
    if (this.localStream) {
      this.localStream.getVideoTracks().forEach(track => {
        track.enabled = this.isVideoEnabled;
      });
    }
    
    this.sendSignalingMessage({
      type: 'video_toggle',
      user_id: this.userId,
      video_enabled: this.isVideoEnabled,
    });
  }

  getRemoteStreams(): Map<string, RemoteParticipant> {
    return this.remoteStreams;
  }

  getParticipants(): string[] {
    return Array.from(this.participants);
  }

  removeParticipant(userId: string): void {
    console.log(`👋 Removing participant: ${userId}`);
    
    // Close peer connection
    this.closePeerConnection(userId);
    
    // Remove from participants set
    this.participants.delete(userId);
    
    // Send signaling message to notify others
    this.sendSignalingMessage({
      type: 'user_removed',
      user_id: userId,
      call_id: this.callId,
    });
    
    // Trigger participant left event
    this.onParticipantLeft?.(userId);
  }

  async leaveCall(): Promise<void> {
    // Clear all reconnection attempts
    this.reconnectTimeouts.forEach(timeout => clearTimeout(timeout));
    this.reconnectTimeouts.clear();
    this.reconnectAttempts.clear();
    
    // Close all peer connections
    this.peerConnections.forEach((pc, userId) => {
      this.closePeerConnection(userId);
    });
    
    // Stop local stream
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => track.stop());
      this.localStream = null;
    }
    
    // Close WebSocket
    if (this.websocket) {
      this.websocket.close();
      this.websocket = null;
    }
    
    // Clear state
    this.remoteStreams.clear();
    this.participants.clear();
    this.callId = null;
    this.userId = null;
  }
}

export const videoCallManager = new VideoCallManager();
