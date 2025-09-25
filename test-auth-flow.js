#!/usr/bin/env node

// Test script to verify the registration and login flow
const API_BASE = 'http://localhost:8000/api/v1';

async function testRegistration() {
  const testUser = {
    email: `test-${Date.now()}@example.com`,
    password: 'testpass123',
    full_name: 'Test User',
    phone_number: '+1234567890'
  };

  console.log('🔐 Testing Registration and Login Flow\n');
  console.log('Test user:', { email: testUser.email, full_name: testUser.full_name });

  try {
    // Test registration
    console.log('\n1. Testing registration...');
    const registerResponse = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(testUser),
    });

    if (!registerResponse.ok) {
      const errorData = await registerResponse.json();
      console.error('❌ Registration failed:', registerResponse.status, errorData);
      return;
    }

    const userData = await registerResponse.json();
    console.log('✅ Registration successful:', userData);

    // Wait a moment before login
    console.log('\n2. Waiting 1 second before login...');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Test login
    console.log('\n3. Testing login...');
    const formData = new URLSearchParams();
    formData.append('username', testUser.email);
    formData.append('password', testUser.password);

    const loginResponse = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData,
    });

    if (!loginResponse.ok) {
      const errorData = await loginResponse.json();
      console.error('❌ Login failed:', loginResponse.status, errorData);
      return;
    }

    const tokens = await loginResponse.json();
    console.log('✅ Login successful:', { 
      token_type: tokens.token_type,
      has_access_token: !!tokens.access_token 
    });

    // Test getting current user
    console.log('\n4. Testing get current user...');
    const userResponse = await fetch(`${API_BASE}/auth/me`, {
      headers: {
        'Authorization': `Bearer ${tokens.access_token}`,
      },
    });

    if (!userResponse.ok) {
      const errorData = await userResponse.json();
      console.error('❌ Get user failed:', userResponse.status, errorData);
      return;
    }

    const currentUser = await userResponse.json();
    console.log('✅ Get current user successful:', currentUser);

    console.log('\n🎉 All tests passed! Registration and login flow working correctly.');

  } catch (error) {
    console.error('❌ Test failed with network error:', error.message);
  }
}

testRegistration();
