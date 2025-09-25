# Background Location Tracking Implementation

## Overview
Conduit now supports background location tracking, allowing users' locations to be updated even when the app is closed or in the background. This is essential for a location-based event app where participants need to see real-time locations of other attendees.

## Key Features

### 🔐 Permission Management
- **Foreground Permission**: Required for basic location access
- **Background Permission**: Required for continuous tracking when app is closed
- **User-Friendly Alerts**: Clear explanations of why permissions are needed

### 📍 Location Tracking Modes
- **Foreground Tracking**: High accuracy (10m), frequent updates (10s) when app is active
- **Background Tracking**: Balanced accuracy (50m), less frequent updates (30s) to save battery
- **Automatic Switching**: Seamlessly transitions between modes based on app state

### 🔋 Battery Optimization
- **Distance-Based Updates**: Only updates when user moves 50+ meters in background
- **Time-Based Updates**: Maximum 30-second intervals in background
- **Foreground Service**: Shows persistent notification during background tracking

### 🛠️ Technical Implementation

#### Dependencies
```bash
npx expo install expo-location expo-task-manager
```

#### Key Components
1. **LocationService** (`src/services/location.ts`)
   - Handles permission requests
   - Manages foreground and background tracking
   - Updates server with location data

2. **Background Task** (`BACKGROUND_LOCATION_TASK`)
   - Runs when app is closed
   - Updates server with location data
   - Handles errors gracefully

3. **MapScreen Integration**
   - Shows background permission status
   - Provides user feedback
   - Manages tracking state

#### Configuration
```typescript
// Background tracking settings
{
  accuracy: Location.Accuracy.Balanced,
  timeInterval: 30000, // 30 seconds
  distanceInterval: 50, // 50 meters
  foregroundService: {
    notificationTitle: 'Conduit Location Tracking',
    notificationBody: 'Tracking your location for event participants',
    notificationColor: '#007AFF',
  },
}
```

## User Experience

### Permission Flow
1. User taps "Start Tracking"
2. App requests foreground location permission
3. App requests background location permission
4. User sees clear explanation of why permissions are needed
5. Tracking begins with appropriate accuracy based on permissions

### Background Behavior
- **With Background Permission**: Location updates every 30 seconds even when app is closed
- **Without Background Permission**: Location only updates when app is active
- **Notification**: Persistent notification shows tracking is active
- **Battery Impact**: Optimized for minimal battery drain

### Visual Feedback
- Console logs show permission status
- User is informed about background tracking capability
- Clear indication when tracking is active/inactive

## Benefits

### For Users
- **Real-time Updates**: See other participants' locations even when app is closed
- **Battery Efficient**: Optimized tracking intervals
- **Transparent**: Clear notifications and permission requests

### For Events
- **Better Coordination**: Organizers can see participant locations
- **Safety**: Know where attendees are during events
- **Analytics**: Track event attendance and movement patterns

## Best Practices

### Development
- Always request permissions in the correct order (foreground first)
- Provide clear explanations for permission requests
- Handle permission denials gracefully
- Test on physical devices (simulators don't support background location)

### User Education
- Explain why background location is needed
- Show benefits of continuous tracking
- Provide easy way to disable if needed

## Expo Go Limitations

### Current Limitation
**Background location tracking is NOT available in Expo Go** due to the `expo-task-manager` native module requirement.

### Solutions for Full Background Location

#### Option 1: Expo Development Build (Recommended)
```bash
# Create a development build with native modules
npx expo install expo-dev-client
npx expo run:ios  # or npx expo run:android
```

#### Option 2: Eject to Bare React Native
```bash
npx expo eject
# Then follow React Native CLI setup
```

#### Option 3: Use Current Implementation (Expo Go Compatible)
- ✅ **Foreground tracking works perfectly**
- ✅ **Location updates when app is active**
- ⚠️ **No background updates when app is closed**
- ✅ **All other features work normally**

### Testing

### Physical Device Required
Background location tracking only works on physical devices, not simulators.

### Test Scenarios
1. **Permission Flow**: Test both granted and denied scenarios
2. **Foreground Updates**: Verify location updates when app is active
3. **Background Updates**: Only available with development build
4. **Network Handling**: Test behavior with poor network connectivity

## Future Enhancements

- **Geofencing**: Trigger actions when entering/leaving event areas
- **Location History**: Store and display location trails
- **Smart Intervals**: Adjust update frequency based on movement
- **Privacy Controls**: Allow users to control location sharing granularity
