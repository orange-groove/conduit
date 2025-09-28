import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, LoginRequest, RegisterRequest } from '../types';
import { apiClient } from '../services/api';
import { locationService } from '../services/location';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  register: (userData: RegisterRequest) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const isAuthenticated = !!user;

  const loadUser = async () => {
    try {
      setIsLoading(true);
      console.log('🔍 Checking if user is authenticated...');
      console.log('🔍 AuthContext: Starting authentication check');
      const currentUser = await apiClient.getCurrentUser();
      console.log('✅ User is authenticated:', currentUser.email);
      setUser(currentUser);
      
      // Start automatic location tracking for authenticated user
      console.log('📍 Starting automatic location tracking for user:', currentUser.id);
      await startAutomaticLocationTracking();
    } catch (error) {
      console.log('❌ No authenticated user found:', error);
      console.log('❌ AuthContext: Setting user to null');
      setUser(null);
      
      // Stop location tracking when user is not authenticated
      console.log('📍 Stopping location tracking - user not authenticated');
      await locationService.stopLocationTracking();
    } finally {
      setIsLoading(false);
      console.log('🔍 AuthContext: Authentication check complete, isLoading = false');
    }
  };

  const startAutomaticLocationTracking = async () => {
    try {
      console.log('📍 AuthContext: Starting automatic location tracking...');
      
      // Use the new initialize method
      await locationService.initialize();
    } catch (error) {
      console.error('❌ AuthContext: Error starting automatic location tracking:', error);
    }
  };

  useEffect(() => {
    loadUser();
    
    // Set up callback for when API client clears tokens
    apiClient.setAuthStateChangeCallback((isAuthenticated) => {
      console.log('🔍 AuthContext: Auth state change callback triggered:', isAuthenticated);
      if (!isAuthenticated) {
        console.log('🔍 AuthContext: Clearing user due to auth state change');
        setUser(null);
      }
    });
  }, []);

  const login = async (credentials: LoginRequest) => {
    try {
      setIsLoading(true);
      await apiClient.login(credentials);
      await loadUser();
      
      // Start location tracking after successful login
      console.log('📍 Login successful - starting location tracking');
      await startAutomaticLocationTracking();
    } catch (error) {
      setIsLoading(false);
      throw error;
    }
  };

  const register = async (userData: RegisterRequest) => {
    try {
      setIsLoading(true);
      // First, register the user
      const newUser = await apiClient.register(userData);
      console.log('Registration successful:', newUser);
      
      // Try auto-login but don't fail if it doesn't work
      try {
        console.log('Waiting briefly before attempting auto-login...');
        // Add a small delay to ensure user is fully created in the database
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        console.log('Attempting auto-login after registration...');
        await apiClient.login({
          username: userData.email,
          password: userData.password,
        });
        // If login successful, load the user data
        await loadUser();
        console.log('Auto-login successful - user is now logged in');
      } catch (loginError) {
        // If auto-login fails, that's okay - registration was still successful
        console.log('Auto-login after registration failed, but registration was successful:', loginError);
        setIsLoading(false);
        // Don't throw the login error, just complete the registration
        // User will need to manually log in
      }
    } catch (error) {
      setIsLoading(false);
      console.error('Registration error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      // Stop location tracking when user logs out
      console.log('📍 Logout - stopping location tracking');
      await locationService.stopLocationTracking();
      
      await apiClient.logout();
      setUser(null);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const updateProfile = async (data: Partial<User>) => {
    try {
      const updatedUser = await apiClient.updateProfile(data);
      setUser(updatedUser);
    } catch (error) {
      throw error;
    }
  };

  const value: AuthContextType = {
    user,
    isLoading,
    isAuthenticated,
    login,
    register,
    logout,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
