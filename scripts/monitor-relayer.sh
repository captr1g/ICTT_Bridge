#!/bin/bash

echo "📊 ICM Relayer Status"
echo "===================="

if [ -f "relayer/relayer-storage/relayer.log" ]; then
    echo "📋 Recent log entries:"
    tail -20 relayer/relayer-storage/relayer.log
else
    echo "⚠️  No log file found"
fi

echo ""
echo "🔍 Check relayer process:"
ps aux | grep icm-relayer | grep -v grep || echo "No relayer process found"

echo ""
echo "🐳 Docker status:"
docker ps | grep icm-relayer || echo "No Docker container running"
