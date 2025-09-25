#!/bin/bash

# Development build script
# This script builds a development version of the app

set -e

echo "🔧 Building development version..."

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Please run this script from the project root directory"
    exit 1
fi

# Check if required environment variables are set
if [ -z "$EXPO_TOKEN" ]; then
    echo "❌ Error: EXPO_TOKEN environment variable is not set"
    echo "Please set it with: export EXPO_TOKEN=your_token_here"
    exit 1
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Install iOS dependencies
echo "📱 Installing iOS dependencies..."
cd ios && pod install && cd ..

# Build development version
echo "🏗️  Building development version..."
cd ios
fastlane development
cd ..

echo "✅ Development build completed!"
echo "📱 You can now install the app on your device"
