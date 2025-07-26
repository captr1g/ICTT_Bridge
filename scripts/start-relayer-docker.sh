#!/bin/bash

set -e

echo "🐳 Starting ICM Relayer with Docker..."
echo "===================================="

# Check if config exists
if [ ! -f "relayer/relayer-config.json" ]; then
    echo "❌ Relayer configuration not found!"
    echo "Run: npm run setup-relayer first"
    exit 1
fi

# Create storage directory
mkdir -p relayer/storage

# Start with docker-compose
cd relayer
docker-compose up -d

echo "✅ ICM Relayer started in Docker"
echo "📊 View logs: docker-compose logs -f icm-relayer"
echo "🛑 Stop relayer: docker-compose down"
