# Conduit - Social Event & Location Sharing App

A React Native app that allows users to connect with friends and family for events and vacations. Features include real-time messaging, location tracking, video calls, and agenda planning.

## Features

- **User Authentication**: Login, registration, and profile management
- **Event Management**: Create, join, and manage events with participants
- **Real-time Messaging**: Chat with event participants or direct messages via WebSocket
- **Location Tracking**: Share and view real-time locations on maps
- **Video Calling**: Start and join video calls with other participants  
- **Calendar & Agenda**: Create and manage agenda items for events
- **Responsive UI**: Clean, modern design with iOS-style interface

## Tech Stack

- **Frontend**: React Native (Expo)
- **Navigation**: React Navigation 6
- **State Management**: React Context + React Query
- **Real-time**: WebSocket for messaging and location updates
- **Maps**: React Native Maps
- **Video**: React Native WebRTC (placeholder implementation)
- **Backend API**: RESTful API with Supabase database

## Screenshots

[Add screenshots here when running the app]

## Prerequisites

- Node.js 20.17.0 or higher
- Expo CLI
- iOS Simulator (for iOS testing)
- Android Studio/Emulator (for Android testing)
- Backend API running at `http://localhost:8000`

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd conduit
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up your backend API**
   - Ensure your backend is running at `http://localhost:8000`
   - The app expects the database schema provided in your setup

4. **Run the app**
   ```bash
   # Start the Expo development server
   npm start

   # Or run directly on iOS
   npm run ios

   # Or run directly on Android
   npm run android
   ```

## Project Structure

```
src/
├── contexts/          # React contexts (Auth, etc.)
├── navigation/        # Navigation configuration
├── screens/          # App screens
│   ├── auth/         # Login/Register screens
│   ├── events/       # Event management screens
│   ├── messages/     # Chat and messaging screens
│   ├── location/     # Map and location screens
│   ├── calendar/     # Calendar and agenda screens
│   ├── video/        # Video calling screens
│   └── profile/      # User profile screens
├── services/         # API client and services
│   ├── api.ts        # HTTP API client
│   ├── websocket.ts  # WebSocket service
│   └── location.ts   # Location service
├── types/            # TypeScript type definitions
└── components/       # Reusable UI components (future)
```

## Key Features Detail

### Authentication
- JWT-based authentication with secure token storage
- User registration with email, name, and optional phone
- Profile management and logout functionality

### Event Management  
- Create events with title, description, location, and dates
- Public/private event visibility settings
- Join/leave events with participant tracking
- Event details with integrated chat, map, and video options

### Real-time Messaging
- WebSocket-based real-time messaging
- Event group chats and direct messaging
- Message history and read receipts
- Automatic reconnection and offline support

### Location Tracking
- GPS-based location sharing with permissions
- Real-time location updates for event participants
- Interactive maps with user markers
- Distance calculations and location history

### Video Calling
- Create and join video calls within events
- Mute/unmute and video on/off controls
- Call duration tracking and participant management
- Placeholder for WebRTC integration

### Calendar & Agenda
- Weekly calendar view with agenda items
- Create agenda items linked to events
- All-day and timed events support
- Event selection and time management

## API Integration

The app integrates with a backend API providing these endpoints:

### Authentication
- `POST /api/v1/auth/login` - User login
- `POST /api/v1/auth/register` - User registration  
- `GET /api/v1/auth/me` - Get current user
- `PUT /api/v1/auth/me` - Update user profile

### Events
- `GET /api/v1/events/` - List user events
- `POST /api/v1/events/` - Create event
- `GET /api/v1/events/{id}` - Get event details
- `POST /api/v1/events/{id}/join` - Join event
- `POST /api/v1/events/{id}/leave` - Leave event

### Messages
- `POST /api/v1/messages/` - Send message
- `GET /api/v1/messages/events/{id}` - Get event messages
- `GET /api/v1/messages/direct/{user_id}` - Get direct messages
- `ws://localhost:8000/api/v1/messages/ws/{user_id}` - WebSocket connection

### Location
- `POST /api/v1/location/update` - Update location
- `GET /api/v1/location/event/{id}` - Get event locations
- `GET /api/v1/location/user/{id}` - Get user location

### Video Calls
- `POST /api/v1/video/` - Create video call
- `GET /api/v1/video/{id}` - Get call details
- `POST /api/v1/video/{id}/join` - Join call
- `POST /api/v1/video/{id}/leave` - Leave call

### Calendar
- `POST /api/v1/agenda/` - Create agenda item
- `GET /api/v1/agenda/event/{id}` - Get event agenda
- `GET /api/v1/agenda/user/calendar` - Get user calendar

## Configuration

### Environment Variables
The app currently uses hardcoded API URLs. For production, consider using environment variables:

```javascript
// In src/services/api.ts
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
```

### Permissions
The app requires these permissions:
- **Location**: For location tracking and maps
- **Camera**: For video calling (when WebRTC is implemented)
- **Microphone**: For video calling (when WebRTC is implemented)

## Development

### Adding New Features
1. Create new screens in appropriate folders under `src/screens/`
2. Add navigation routes in `src/navigation/AppNavigator.tsx`
3. Add API endpoints in `src/services/api.ts`
4. Update TypeScript types in `src/types/index.ts`

### State Management
The app uses React Context for global state:
- `AuthContext`: User authentication and profile data
- Additional contexts can be added for features like real-time notifications

### Styling
The app uses React Native StyleSheet with a consistent design system:
- Primary color: `#007AFF` (iOS blue)
- Background: `#F5F5F5` (light gray)
- Cards: `#FFFFFF` with subtle shadows
- Text: `#1D1D1F` (dark) and `#666666` (secondary)

## Known Issues & Future Improvements

### Current Limitations
- WebRTC video calling is placeholder implementation
- Maps require additional configuration for production
- Push notifications not implemented
- Offline message queue needs improvement

### Planned Features
- Push notifications for messages and events
- File/image sharing in messages
- Event invitations via email/SMS
- Advanced location features (geofencing, arrival notifications)
- Screen sharing in video calls
- Message reactions and threading

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For support, please open an issue in the GitHub repository or contact the development team.

---

**Built with ❤️ using React Native and Expo**
