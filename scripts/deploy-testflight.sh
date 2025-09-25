#!/bin/bash

# Deploy to TestFlight script
# This script builds and uploads the app to TestFlight

set -e

echo "🚀 Starting TestFlight deployment..."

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

# Check if Fastlane is installed
if ! command -v fastlane &> /dev/null; then
    echo "❌ Error: Fastlane is not installed"
    echo "Please install it with: gem install fastlane"
    exit 1
fi

# Check if we're on the right branch
CURRENT_BRANCH=$(git branch --show-current)
if [ "$CURRENT_BRANCH" != "main" ] && [ "$CURRENT_BRANCH" != "master" ]; then
    echo "⚠️  Warning: You're not on main/master branch (current: $CURRENT_BRANCH)"
    read -p "Do you want to continue? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Check if there are uncommitted changes
if [ -n "$(git status --porcelain)" ]; then
    echo "⚠️  Warning: You have uncommitted changes"
    read -p "Do you want to continue? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Install iOS dependencies
echo "📱 Installing iOS dependencies..."
cd ios && pod install && cd ..

# Run Fastlane
echo "🏗️  Building and uploading to TestFlight..."
cd ios
fastlane beta
cd ..

echo "✅ TestFlight deployment completed!"
echo "📱 Check your App Store Connect dashboard for the new build"
echo "🔗 https://appstoreconnect.apple.com"
