import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as JotaiProvider } from 'jotai';
import { QueryProvider } from './src/providers/QueryProvider';
import { AuthProvider } from './src/contexts/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';

export default function App() {
  return (
    <JotaiProvider>
      <QueryProvider>
        <SafeAreaProvider>
          <AuthProvider>
            <AppNavigator />
            <StatusBar barStyle="dark-content" />
          </AuthProvider>
        </SafeAreaProvider>
      </QueryProvider>
    </JotaiProvider>
  );
}
