#!/bin/bash

# Download Chrome Headless Shell 149.0.7790.0 for Remotion 4.0.474
# This script downloads the correct Chrome version that Remotion expects

CHROME_VERSION="149.0.7790.0"
DOWNLOAD_URL="https://storage.googleapis.com/chrome-for-testing-public/${CHROME_VERSION}/linux64/chrome-headless-shell-linux64.zip"
INSTALL_DIR="/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/linux-${CHROME_VERSION}"
TEMP_DIR="/tmp/chrome-download"

echo "=== Downloading Chrome Headless Shell ${CHROME_VERSION} ==="
echo "Download URL: ${DOWNLOAD_URL}"
echo "Install directory: ${INSTALL_DIR}"

# Create temporary directory
mkdir -p "${TEMP_DIR}"
cd "${TEMP_DIR}"

# Download Chrome
echo "Downloading..."
curl -L -o chrome-headless-shell.zip "${DOWNLOAD_URL}"

if [ $? -ne 0 ]; then
    echo "ERROR: Download failed"
    exit 1
fi

echo "Download complete. Extracting..."

# Remove old version if exists
rm -rf "${INSTALL_DIR}"
mkdir -p "${INSTALL_DIR}"

# Extract
unzip -q chrome-headless-shell.zip -d "${INSTALL_DIR}"

if [ $? -ne 0 ]; then
    echo "ERROR: Extraction failed"
    exit 1
fi

# Set permissions
chmod +x "${INSTALL_DIR}/chrome-headless-shell-linux64/chrome-headless-shell"

echo ""
echo "=== Installation Complete ==="
echo "Chrome path: ${INSTALL_DIR}/chrome-headless-shell-linux64/chrome-headless-shell"
echo ""
echo "Now update your .env.production and ecosystem.config.js:"
echo "REMOTION_CHROME_PATH=${INSTALL_DIR}/chrome-headless-shell-linux64/chrome-headless-shell"

# Cleanup
rm -f chrome-headless-shell.zip

echo ""
echo "Done!"
