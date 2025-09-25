#!/bin/bash

# Quick setup script - minimal installation
# This script does basic setup without hanging on gem installs

set -e

echo "🚀 Quick deployment setup..."

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Please run this script from the project root directory"
    exit 1
fi

# Install project dependencies
echo "📦 Installing project dependencies..."
npm install

# Make scripts executable
echo "🔧 Making scripts executable..."
chmod +x scripts/*.sh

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

echo "✅ Quick setup completed!"
echo ""
echo "📋 Manual installation steps:"
echo "1. Install Expo CLI: npm install -g @expo/cli"
echo "2. Install Fastlane: gem install fastlane"
echo "3. Install CocoaPods: gem install cocoapods"
echo "4. Update your .env file with actual values"
echo "5. Configure GitHub Secrets in your repository"
echo "6. Update fastlane/Appfile with your app details"
echo ""
echo "📚 For detailed instructions, see DEPLOYMENT_SETUP.md"
