# TestFlight Deployment Setup Guide

This guide will help you set up automated TestFlight deployments using GitHub Actions and Fastlane.

## Prerequisites

### 1. Apple Developer Account
- Active Apple Developer Program membership
- App Store Connect access
- App registered in App Store Connect

### 2. Required Tools
```bash
# Install Fastlane
gem install fastlane

# Install Expo CLI
npm install -g @expo/cli

# Install EAS CLI
npm install -g @expo/eas-cli
```

### 3. App Store Connect API Key
1. Go to [App Store Connect](https://appstoreconnect.apple.com)
2. Navigate to Users and Access > Keys
3. Create a new API Key with App Manager role
4. Download the `.p8` file and note the Key ID and Issuer ID

## Configuration

### 1. Update Fastlane Configuration

Edit `fastlane/Appfile` with your app details:

```ruby
# Replace with your actual values
app_identifier("com.yourcompany.conduit")
apple_id("your-apple-id@example.com")
team_id("YOUR_TEAM_ID")
api_key_id("YOUR_API_KEY_ID")
api_issuer_id("YOUR_ISSUER_ID")
```

### 2. Set Up GitHub Secrets

Go to your GitHub repository > Settings > Secrets and variables > Actions, and add:

```
EXPO_TOKEN=your_expo_token
APP_STORE_CONNECT_API_KEY_ID=your_api_key_id
APP_STORE_CONNECT_API_ISSUER_ID=your_issuer_id
APP_STORE_CONNECT_API_KEY=your_api_key_content
MATCH_PASSWORD=your_match_password
MATCH_GIT_URL=your_match_repo_url
```

### 3. Environment Variables

Create a `.env` file in your project root:

```bash
EXPO_TOKEN=your_expo_token_here
APP_STORE_CONNECT_API_KEY_ID=your_api_key_id
APP_STORE_CONNECT_API_ISSUER_ID=your_issuer_id
```

## Usage

### Automated Deployment (GitHub Actions)

The workflow automatically triggers on push to `main` or `master` branch:

```bash
git add .
git commit -m "feat: new feature"
git push origin main
```

### Local Deployment

#### Option 1: Using npm scripts
```bash
# Deploy to TestFlight
npm run deploy:testflight

# Build development version
npm run build:development

# Run Fastlane directly
npm run fastlane:beta
```

#### Option 2: Using scripts directly
```bash
# Make scripts executable (if not already)
chmod +x scripts/*.sh

# Deploy to TestFlight
./scripts/deploy-testflight.sh

# Build development version
./scripts/build-development.sh
```

#### Option 3: Using Fastlane directly
```bash
cd ios
fastlane beta
```

## Build Types

### 1. TestFlight (Beta)
- For internal testing
- Uploads to TestFlight
- Skips App Store review
- Available to internal testers immediately

### 2. Development
- For development and testing
- Installs directly on device
- No App Store Connect upload

### 3. Release
- For App Store submission
- Goes through App Store review
- Available to public after approval

## Troubleshooting

### Common Issues

#### 1. "No such file or directory" error
```bash
# Make sure scripts are executable
chmod +x scripts/*.sh
```

#### 2. "EXPO_TOKEN not set" error
```bash
# Set your Expo token
export EXPO_TOKEN=your_token_here
```

#### 3. "Fastlane not found" error
```bash
# Install Fastlane
gem install fastlane
```

#### 4. "Pod install failed" error
```bash
# Update CocoaPods
sudo gem install cocoapods
cd ios && pod install --repo-update
```

### Build Failures

#### 1. Check GitHub Actions logs
- Go to Actions tab in your GitHub repository
- Click on the failed workflow
- Check the logs for specific error messages

#### 2. Check Fastlane logs
```bash
cd ios
fastlane beta --verbose
```

#### 3. Check Expo build status
```bash
eas build:list
```

## Best Practices

### 1. Version Management
- Use semantic versioning (1.0.0, 1.0.1, etc.)
- Increment build numbers for each TestFlight upload
- Tag releases in Git

### 2. Branch Strategy
- Use `main` branch for production builds
- Use feature branches for development
- Never commit directly to `main`

### 3. Testing
- Test builds locally before pushing
- Use development builds for testing
- Use TestFlight for beta testing

### 4. Security
- Never commit API keys or tokens
- Use GitHub Secrets for sensitive data
- Rotate API keys regularly

## Monitoring

### 1. Build Status
- Check GitHub Actions for build status
- Monitor App Store Connect for upload status
- Set up notifications for build failures

### 2. TestFlight
- Monitor crash reports
- Check user feedback
- Track download statistics

## Advanced Configuration

### 1. Custom Build Scripts
You can create custom build scripts in the `scripts/` directory:

```bash
# Example: Custom build with specific configuration
#!/bin/bash
export EXPO_TOKEN=your_token
export BUILD_TYPE=production
./scripts/deploy-testflight.sh
```

### 2. Multiple Environments
Set up different configurations for different environments:

```ruby
# fastlane/Fastfile
lane :staging do
  expo_build(
    platform: "ios",
    type: "archive",
    env: "staging"
  )
end
```

### 3. Automated Testing
Add automated tests to your build pipeline:

```ruby
# fastlane/Fastfile
before_all do
  run_tests
end
```

## Support

If you encounter issues:

1. Check the [Fastlane documentation](https://docs.fastlane.tools/)
2. Check the [Expo documentation](https://docs.expo.dev/)
3. Check the [GitHub Actions documentation](https://docs.github.com/en/actions)
4. Create an issue in your repository

## Next Steps

1. Set up your App Store Connect API key
2. Configure GitHub Secrets
3. Test the deployment locally
4. Push to main branch to trigger automated build
5. Monitor the build in GitHub Actions
6. Check TestFlight for the new build
