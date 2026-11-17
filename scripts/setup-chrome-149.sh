#!/bin/bash
set -e

CHROME_ZIP="/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/chrome-headless-shell-linux64.zip"
INSTALL_DIR="/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/linux-149.0.7790.0"
CHROME_PATH="${INSTALL_DIR}/chrome-headless-shell-linux64/chrome-headless-shell"

echo "=== Setting up Chrome Headless Shell 149 ==="

# Check if zip exists
if [ ! -f "$CHROME_ZIP" ]; then
    echo "ERROR: Chrome zip file not found at $CHROME_ZIP"
    echo "Please upload the file first using:"
    echo "scp C:\\Users\\sap\\Downloads\\chrome-headless-shell-linux64.zip shenmian@120.53.222.178:/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/"
    exit 1
fi

# Create install directory
mkdir -p "$INSTALL_DIR"

# Extract
echo "Extracting..."
cd "$INSTALL_DIR"
unzip -q "$CHROME_ZIP"

# Set permissions
chmod +x "$CHROME_PATH"

# Verify
if [ ! -x "$CHROME_PATH" ]; then
    echo "ERROR: Chrome executable not found at $CHROME_PATH"
    exit 1
fi

echo "Chrome installed at: $CHROME_PATH"

# Update .env.production
echo ""
echo "=== Updating .env.production ==="
sed -i "s|REMOTION_CHROME_PATH=.*|REMOTION_CHROME_PATH=${CHROME_PATH}|" /data/mymaic/.env.production
grep "REMOTION_CHROME_PATH" /data/mymaic/.env.production

# Update ecosystem.config.js
echo ""
echo "=== Updating ecosystem.config.js ==="
sed -i "s|REMOTION_CHROME_PATH:.*|REMOTION_CHROME_PATH: '${CHROME_PATH}',|" /data/mymaic/ecosystem.config.js
grep "REMOTION_CHROME_PATH" /data/mymaic/ecosystem.config.js

# Restart PM2
echo ""
echo "=== Restarting PM2 ==="
cd /data/mymaic
pm2 restart ecosystem.config.js

# Verify environment
sleep 3
PID=$(pm2 pid mymaic)
echo "PM2 PID: $PID"
echo "Environment check:"
cat /proc/$PID/environ 2>/dev/null | tr '\0' '\n' | grep REMOTION_CHROME_PATH

echo ""
echo "=== Setup Complete ==="
