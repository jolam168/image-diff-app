#!/bin/bash

echo "🚀 Setting up Image Diff App..."

# Create project structure
mkdir -p image-diff-app/src
mkdir -p image-diff-app/assets
mkdir -p image-diff-app/dist
cd image-diff-app

echo "📁 Created project structure"

# Create package.json
cat > package.json << 'EOF'
{
  "name": "image-diff-app",
  "version": "1.0.0",
  "description": "Image difference detection app for macOS",
  "main": "src/main.js",
  "scripts": {
    "start": "electron .",
    "dev": "electron . --dev",
    "build": "electron-builder",
    "dist": "electron-builder --mac",
    "cli": "node src/cli.js"
  },
  "keywords": ["image", "diff", "comparison", "electron", "macos"],
  "author": "Your Name",
  "license": "MIT",
  "devDependencies": {
    "electron": "^28.0.0",
    "electron-builder": "^24.9.1"
  },
  "dependencies": {
    "pixelmatch": "^5.3.0",
    "pngjs": "^7.0.0",
    "sharp": "^0.33.1",
    "jimp": "^0.22.10"
  },
  "build": {
    "appId": "com.yourcompany.image-diff-app",
    "productName": "Image Diff",
    "directories": {
      "output": "dist"
    },
    "mac": {
      "target": "dmg",
      "category": "public.app-category.developer-tools",
      "icon": "assets/icon.icns"
    },
    "files": [
      "src/**/*",
      "assets/**/*",
      "node_modules/**/*"
    ]
  }
}
EOF

echo "📝 Created package.json"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

echo "✅ Project setup complete!"
echo ""
echo "Next steps:"
echo "1. Copy the remaining source files from the artifacts into src/"
echo "2. Run 'npm start' to launch the GUI"
echo "3. Run 'npm run cli -- image1.png image2.png' for CLI mode"
echo "4. Run 'npm run dist' to build for distribution"