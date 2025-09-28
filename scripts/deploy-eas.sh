#!/bin/bash

# Exit immediately if a command exits with a non-zero status.
set -e

echo "🚀 Starting EAS deployment..."

# Check if EXPO_TOKEN is set
if [ -z "$EXPO_TOKEN" ]; then
    echo "❌ Error: EXPO_TOKEN environment variable is not set"
    echo "Please set it with: export EXPO_TOKEN=your_token_here"
    exit 1
fi

# Check if EAS CLI is installed
if ! command -v eas &> /dev/null; then
    echo "❌ Error: EAS CLI is not installed"
    echo "Install it with: npm install -g @expo/eas-cli"
    exit 1
fi

# Install npm dependencies
echo "📦 Installing npm dependencies..."
npm install

# Build and submit to TestFlight
echo "🏗️  Building and submitting to TestFlight..."
eas build --platform ios --profile testflight --non-interactive

echo "✅ EAS deployment completed!"
echo "📱 Check your App Store Connect dashboard for the new build"
echo "🔗 https://appstoreconnect.apple.com"
