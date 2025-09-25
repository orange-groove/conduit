#!/usr/bin/env node

// Simple script to test if the backend API is reachable
const fetch = require('node-fetch');

const API_BASE = 'http://localhost:8000';

async function testEndpoint(url, method = 'GET', body = null) {
  try {
    console.log(`Testing ${method} ${url}...`);
    
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    
    if (body) {
      options.body = JSON.stringify(body);
    }
    
    const response = await fetch(url, options);
    const text = await response.text();
    
    console.log(`  Status: ${response.status}`);
    console.log(`  Response: ${text.slice(0, 200)}${text.length > 200 ? '...' : ''}`);
    console.log('');
    
    return response.ok;
  } catch (error) {
    console.log(`  Error: ${error.message}`);
    console.log('');
    return false;
  }
}

async function runTests() {
  console.log('🔍 Testing Conduit API Connectivity\n');
  
  const tests = [
    ['Health Check', `${API_BASE}/health`],
    ['API Root', `${API_BASE}/api/v1/`],
    ['Docs', `${API_BASE}/docs`],
    ['Auth Register', `${API_BASE}/api/v1/auth/register`, 'POST', {
      email: 'test@example.com',
      password: 'testpass123',
      full_name: 'Test User'
    }],
  ];
  
  let passedTests = 0;
  
  for (const [name, url, method, body] of tests) {
    const passed = await testEndpoint(url, method, body);
    if (passed) passedTests++;
  }
  
  console.log(`\n📊 Results: ${passedTests}/${tests.length} tests passed`);
  
  if (passedTests === 0) {
    console.log('\n❌ Backend appears to be unreachable. Please:');
    console.log('1. Check if your backend server is running');
    console.log('2. Verify it\'s running on http://localhost:8000');
    console.log('3. Check if there are any firewall or network issues');
  } else if (passedTests < tests.length) {
    console.log('\n⚠️  Backend is partially reachable but some endpoints failed');
    console.log('Please check your backend implementation');
  } else {
    console.log('\n✅ All tests passed! Backend should be working');
  }
}

runTests().catch(console.error);
