import {
  RTCPeerConnection,
  RTCView,
  mediaDevices,
  MediaStream,
  MediaStreamTrack,
} from 'react-native-webrtc';

export interface WebRTCConfig {
  iceServers: RTCIceServer[];
}

export class WebRTCService {
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;
  private config: WebRTCConfig;

  constructor() {
    this.config = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    };
  }

  async initializeLocalStream(): Promise<MediaStream> {
    try {
      console.log('🎥 Requesting camera and microphone access...');
      
      const stream = await mediaDevices.getUserMedia({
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

      console.log('✅ Local stream obtained:', {
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length,
      });

      this.localStream = stream;
      return stream;
    } catch (error) {
      console.error('❌ Error getting local stream:', error);
      throw new Error('Failed to access camera and microphone. Please check permissions.');
    }
  }

  async createPeerConnection(): Promise<RTCPeerConnection> {
    try {
      console.log('🔗 Creating peer connection...');
      
      this.peerConnection = new RTCPeerConnection(this.config);

      // Add local stream to peer connection
      if (this.localStream) {
        this.localStream.getTracks().forEach(track => {
          console.log('📡 Adding track to peer connection:', track.kind);
          this.peerConnection?.addTrack(track, this.localStream!);
        });
      }

      // Handle remote stream
      this.peerConnection.ontrack = (event) => {
        console.log('📺 Remote stream received');
        this.remoteStream = event.streams[0];
      };

      // Handle ICE candidates
      this.peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          console.log('🧊 ICE candidate generated');
          // Send ICE candidate to remote peer via signaling server
          this.onIceCandidate?.(event.candidate);
        }
      };

      // Handle connection state changes
      this.peerConnection.onconnectionstatechange = () => {
        console.log('🔗 Connection state:', this.peerConnection?.connectionState);
        this.onConnectionStateChange?.(this.peerConnection?.connectionState || 'disconnected');
      };

      console.log('✅ Peer connection created');
      return this.peerConnection;
    } catch (error) {
      console.error('❌ Error creating peer connection:', error);
      throw error;
    }
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized');
    }

    try {
      console.log('📞 Creating offer...');
      const offer = await this.peerConnection.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      
      await this.peerConnection.setLocalDescription(offer);
      console.log('✅ Offer created and set as local description');
      return offer;
    } catch (error) {
      console.error('❌ Error creating offer:', error);
      throw error;
    }
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized');
    }

    try {
      console.log('📞 Creating answer...');
      const answer = await this.peerConnection.createAnswer();
      
      await this.peerConnection.setLocalDescription(answer);
      console.log('✅ Answer created and set as local description');
      return answer;
    } catch (error) {
      console.error('❌ Error creating answer:', error);
      throw error;
    }
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized');
    }

    try {
      console.log('📥 Setting remote description...');
      await this.peerConnection.setRemoteDescription(description);
      console.log('✅ Remote description set');
    } catch (error) {
      console.error('❌ Error setting remote description:', error);
      throw error;
    }
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized');
    }

    try {
      console.log('🧊 Adding ICE candidate...');
      await this.peerConnection.addIceCandidate(candidate);
      console.log('✅ ICE candidate added');
    } catch (error) {
      console.error('❌ Error adding ICE candidate:', error);
      throw error;
    }
  }

  toggleAudio(): boolean {
    if (!this.localStream) return false;

    const audioTracks = this.localStream.getAudioTracks();
    const isEnabled = audioTracks[0]?.enabled ?? false;
    
    audioTracks.forEach(track => {
      track.enabled = !isEnabled;
    });

    console.log(`🎤 Audio ${!isEnabled ? 'enabled' : 'disabled'}`);
    return !isEnabled;
  }

  toggleVideo(): boolean {
    if (!this.localStream) return false;

    const videoTracks = this.localStream.getVideoTracks();
    const isEnabled = videoTracks[0]?.enabled ?? false;
    
    videoTracks.forEach(track => {
      track.enabled = !isEnabled;
    });

    console.log(`📹 Video ${!isEnabled ? 'enabled' : 'disabled'}`);
    return !isEnabled;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getRemoteStream(): MediaStream | null {
    return this.remoteStream;
  }

  getConnectionState(): string {
    return this.peerConnection?.connectionState || 'disconnected';
  }

  // Event handlers
  onIceCandidate?: (candidate: RTCIceCandidateInit) => void;
  onConnectionStateChange?: (state: string) => void;

  async cleanup(): Promise<void> {
    console.log('🧹 Cleaning up WebRTC resources...');

    // Stop all tracks
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => {
        track.stop();
      });
      this.localStream = null;
    }

    // Close peer connection
    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = null;
    }

    this.remoteStream = null;
    console.log('✅ WebRTC cleanup completed');
  }
}

export const webrtcService = new WebRTCService();
