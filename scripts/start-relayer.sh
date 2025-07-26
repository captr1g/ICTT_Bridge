#!/bin/bash

set -e

echo "🚀 Starting ICM Relayer..."
echo "=========================="

# Check if config exists
if [ ! -f "relayer/relayer-config.json" ]; then
    echo "❌ Relayer configuration not found!"
    echo "Run: npm run setup-relayer first"
    exit 1
fi

# Create storage directory
mkdir -p relayer/relayer-storage

# Start relayer
echo "Starting relayer with configuration..."
./relayer/icm-relayer --config-file relayer/relayer-config.json
