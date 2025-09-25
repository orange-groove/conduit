# Manual Deployment Setup

Since the automated setup script can hang on gem installations, here's a manual step-by-step guide:

## Step 1: Install Required Tools

### Install Node.js and npm
```bash
# Check if already installed
node --version
npm --version
```

### Install Expo CLI
```bash
npm install -g @expo/cli
```

### Install Fastlane (this can take a while)
```bash
# Option 1: Install globally
gem install fastlane

# Option 2: Install with bundler (recommended)
gem install bundler
bundle init
echo "gem 'fastlane'" >> Gemfile
bundle install
```

### Install CocoaPods (for iOS)
```bash
gem install cocoapods
```

## Step 2: Configure Your App

### 1. Update fastlane/Appfile
Edit `fastlane/Appfile` with your actual app details:

```ruby
# Replace these with your actual values
app_identifier("com.yourcompany.conduit")
apple_id("your-apple-id@example.com")
team_id("YOUR_TEAM_ID")
api_key_id("YOUR_API_KEY_ID")
api_issuer_id("YOUR_ISSUER_ID")
```

### 2. Set up Environment Variables
Create a `.env` file in your project root:

```bash
# Get your Expo token from: https://expo.dev/settings/access-tokens
EXPO_TOKEN=your_expo_token_here

# Get these from App Store Connect > Users and Access > Keys
APP_STORE_CONNECT_API_KEY_ID=your_api_key_id
APP_STORE_CONNECT_API_ISSUER_ID=your_issuer_id
```

### 3. Configure GitHub Secrets
Go to your GitHub repository > Settings > Secrets and variables > Actions:

```
EXPO_TOKEN=your_expo_token
APP_STORE_CONNECT_API_KEY_ID=your_api_key_id
APP_STORE_CONNECT_API_ISSUER_ID=your_issuer_id
APP_STORE_CONNECT_API_KEY=your_api_key_content
MATCH_PASSWORD=your_match_password
MATCH_GIT_URL=your_match_repo_url
```

## Step 3: Test Local Deployment

### Quick Test
```bash
# Run the quick setup
./scripts/quick-setup.sh

# Test deployment (make sure to set EXPO_TOKEN first)
export EXPO_TOKEN=your_token_here
npm run deploy:testflight
```

### Manual Test
```bash
# Install dependencies
npm install

# Install iOS dependencies
cd ios && pod install && cd ..

# Test Fastlane
cd ios
fastlane beta
cd ..
```

## Step 4: Automated Deployment

Once everything is set up:

1. **Push to main branch** to trigger automated build:
   ```bash
   git add .
   git commit -m "feat: setup deployment"
   git push origin main
   ```

2. **Check GitHub Actions** for build status

3. **Check TestFlight** for the new build

## Troubleshooting

### Common Issues

#### 1. "gem install" hangs
```bash
# Try installing with specific version
gem install fastlane --version 2.212.2

# Or use bundler
bundle install
```

#### 2. "pod install" fails
```bash
# Update CocoaPods
sudo gem install cocoapods
cd ios && pod install --repo-update
```

#### 3. "EXPO_TOKEN not set"
```bash
# Set your token
export EXPO_TOKEN=your_token_here

# Or add to .env file
echo "EXPO_TOKEN=your_token_here" >> .env
```

#### 4. Fastlane permissions error
```bash
# Make sure you have the right permissions
sudo gem install fastlane
```

### Alternative: Use Docker

If you're having issues with local installations, you can use Docker:

```bash
# Create Dockerfile
cat > Dockerfile << EOF
FROM node:18
RUN gem install fastlane
RUN gem install cocoapods
WORKDIR /app
COPY . .
RUN npm install
RUN cd ios && pod install
EOF

# Build and run
docker build -t conduit-build .
docker run -it conduit-build
```

## Next Steps

1. **Test locally** with `npm run deploy:testflight`
2. **Push to main** to trigger automated build
3. **Monitor GitHub Actions** for build status
4. **Check TestFlight** for the new build
5. **Set up notifications** for build failures

## Support

If you encounter issues:

1. Check the [Fastlane documentation](https://docs.fastlane.tools/)
2. Check the [Expo documentation](https://docs.expo.dev/)
3. Check the [GitHub Actions documentation](https://docs.github.com/en/actions)
4. Create an issue in your repository
