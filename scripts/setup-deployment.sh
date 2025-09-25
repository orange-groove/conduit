#!/bin/bash

# Setup deployment environment script
# This script helps set up the deployment environment

set -e

echo "🔧 Setting up deployment environment..."

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Please run this script from the project root directory"
    exit 1
fi

# Check if required tools are installed
echo "🔍 Checking required tools..."

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Error: Node.js is not installed"
    echo "Please install Node.js from https://nodejs.org/"
    exit 1
fi

# Check npm
if ! command -v npm &> /dev/null; then
    echo "❌ Error: npm is not installed"
    exit 1
fi

# Check if Expo CLI is installed (includes EAS CLI)
if ! command -v expo &> /dev/null; then
    echo "📦 Installing Expo CLI (includes EAS CLI)..."
    npm install -g @expo/cli
fi

# Check if Fastlane is installed
if ! command -v fastlane &> /dev/null; then
    echo "📦 Installing Fastlane..."
    gem install fastlane
fi

# Check if CocoaPods is installed (for iOS)
if ! command -v pod &> /dev/null; then
    echo "📦 Installing CocoaPods..."
    gem install cocoapods
fi

# Install project dependencies
echo "📦 Installing project dependencies..."
npm install

# Install iOS dependencies
if [ -d "ios" ]; then
    echo "📱 Installing iOS dependencies..."
    cd ios && pod install && cd ..
fi

# Check environment variables
echo "🔍 Checking environment variables..."

if [ -z "$EXPO_TOKEN" ]; then
    echo "⚠️  Warning: EXPO_TOKEN is not set"
    echo "Please set it with: export EXPO_TOKEN=your_token_here"
    echo "You can get your token from: https://expo.dev/settings/access-tokens"
fi

# Create .env file if it doesn't exist
if [ ! -f ".env" ]; then
    echo "📝 Creating .env file..."
    cat > .env << EOF
# Expo Configuration
EXPO_TOKEN=your_expo_token_here

# App Store Connect Configuration
APP_STORE_CONNECT_API_KEY_ID=your_api_key_id
APP_STORE_CONNECT_API_ISSUER_ID=your_issuer_id

# Match Configuration (optional)
MATCH_PASSWORD=your_match_password
MATCH_GIT_URL=your_match_repo_url
EOF
    echo "✅ Created .env file. Please update it with your actual values."
fi

# Make scripts executable
echo "🔧 Making scripts executable..."
chmod +x scripts/*.sh

# Check if GitHub Actions workflow exists
if [ ! -f ".github/workflows/ios-testflight.yml" ]; then
    echo "⚠️  Warning: GitHub Actions workflow not found"
    echo "Please make sure the workflow file is in .github/workflows/ios-testflight.yml"
fi

# Check if Fastlane configuration exists
if [ ! -f "fastlane/Fastfile" ]; then
    echo "⚠️  Warning: Fastlane configuration not found"
    echo "Please make sure the Fastfile is in fastlane/Fastfile"
fi

echo "✅ Deployment environment setup completed!"
echo ""
echo "📋 Next steps:"
echo "1. Update your .env file with actual values"
echo "2. Configure GitHub Secrets in your repository"
echo "3. Update fastlane/Appfile with your app details"
echo "4. Test the deployment locally with: npm run deploy:testflight"
echo ""
echo "📚 For more information, see DEPLOYMENT_SETUP.md"
