#!/usr/bin/env node

/**
 * ICM Relayer Setup and Configuration Script
 * 
 * This script helps set up and configure an ICM relayer for cross-chain message delivery
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const { execSync } = require('child_process');
require('dotenv').config();

class ICMRelayerSetup {
    constructor() {
        this.loadConfig();
        this.setupProviders();
    }

    loadConfig() {
        this.config = {
            fuji: {
                rpcUrl: process.env.FUJI_RPC_URL,
                wsUrl: process.env.FUJI_WS_URL || process.env.FUJI_RPC_URL.replace('https://', 'wss://').replace('/rpc', '/ws'),
                blockchainId: process.env.FUJI_BLOCKCHAIN_ID,
                subnetId: "11111111111111111111111111111111LpoYY", // C-Chain subnet ID
                chainId: process.env.FUJI_CHAIN_ID
            },
            subnet: {
                rpcUrl: process.env.SUBNET_RPC_URL,
                wsUrl: process.env.SUBNET_WS_URL || process.env.SUBNET_RPC_URL.replace('https://', 'wss://'),
                blockchainId: process.env.SUBNET_BLOCKCHAIN_ID,
                subnetId: process.env.SUBNET_ID || "2ebCneCbwthjQ1rYT41nhd7M76Hc6YmosMAQrTFhBq8qeqh6tt", // Default subnet ID
                chainId: process.env.SUBNET_CHAIN_ID
            },
            relayer: {
                privateKey: process.env.RELAYER_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY,
                rewardAddress: process.env.RELAYER_REWARD_ADDRESS || process.env.DEPLOYER_ADDRESS,
                logLevel: process.env.RELAYER_LOG_LEVEL || "info"
            }
        };
    }

    setupProviders() {
        this.providers = {
            fuji: new ethers.JsonRpcProvider(this.config.fuji.rpcUrl),
            subnet: new ethers.JsonRpcProvider(this.config.subnet.rpcUrl)
        };
    }

    async loadDeployedAddresses() {
        const addresses = {};
        const addressFiles = [
            'fuji_TeleporterMessenger.txt',
            'subnet_TeleporterMessenger.txt'
        ];

        for (const file of addressFiles) {
            const filePath = path.join('deployed_addresses', file);
            if (fs.existsSync(filePath)) {
                const key = file.replace('.txt', '');
                addresses[key] = fs.readFileSync(filePath, 'utf8').trim();
            }
        }
        
        return addresses;
    }

    async downloadRelayerBinary() {
        console.log(chalk.blue('\n📥 Downloading ICM Relayer Binary...'));
        
        const platform = process.platform;
        const arch = process.arch;
        
        // Determine the correct binary URL based on platform
        let binaryUrl;
        let binaryName;
        
        if (platform === 'darwin') {
            if (arch === 'arm64') {
                binaryUrl = 'https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-darwin-arm64';
            } else {
                binaryUrl = 'https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-darwin-amd64';
            }
            binaryName = 'icm-relayer';
        } else if (platform === 'linux') {
            if (arch === 'arm64') {
                binaryUrl = 'https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-linux-arm64';
            } else {
                binaryUrl = 'https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-linux-amd64';
            }
            binaryName = 'icm-relayer';
        } else {
            throw new Error(`Unsupported platform: ${platform}`);
        }

        try {
            console.log(chalk.gray(`Downloading from: ${binaryUrl}`));
            
            // Create relayer directory
            if (!fs.existsSync('relayer')) {
                fs.mkdirSync('relayer');
            }
            
            // Download binary
            execSync(`curl -L "${binaryUrl}" -o "relayer/${binaryName}"`, { stdio: 'inherit' });
            
            // Make executable
            execSync(`chmod +x relayer/${binaryName}`, { stdio: 'inherit' });
            
            console.log(chalk.green('✅ ICM Relayer binary downloaded successfully!'));
            return path.join('relayer', binaryName);
            
        } catch (error) {
            console.error(chalk.red('❌ Failed to download relayer binary:'), error.message);
            throw error;
        }
    }

    async generateRelayerConfig() {
        console.log(chalk.blue('\n⚙️  Generating Relayer Configuration...'));
        
        const addresses = await this.loadDeployedAddresses();
        
        if (!addresses.fuji_TeleporterMessenger || !addresses.subnet_TeleporterMessenger) {
            throw new Error('TeleporterMessenger addresses not found. Please deploy contracts first.');
        }

        const config = {
            "log-level": this.config.relayer.logLevel,
            "p-chain-api": {
                "base-url": "https://api.avax-test.network",
                "query-parameters": {},
                "http-headers": {}
            },
            "info-api": {
                "base-url": "https://api.avax-test.network",
                "query-parameters": {},
                "http-headers": {}
            },
            "storage-location": "./relayer-storage",
            "process-missed-blocks": false,
            "manual-warp-messages": [],
            "source-blockchains": [
                {
                    "subnet-id": this.config.fuji.subnetId,
                    "blockchain-id": this.config.fuji.blockchainId,
                    "vm": "evm",
                    "rpc-endpoint": {
                        "base-url": this.config.fuji.rpcUrl,
                        "query-parameters": {},
                        "http-headers": {}
                    },
                    "ws-endpoint": {
                        "base-url": this.config.fuji.wsUrl,
                        "query-parameters": {},
                        "http-headers": {}
                    },
                    "message-contracts": {
                        [addresses.fuji_TeleporterMessenger]: {
                            "message-format": "teleporter",
                            "settings": {
                                "reward-address": this.config.relayer.rewardAddress
                            }
                        }
                    }
                },
                {
                    "subnet-id": this.config.subnet.subnetId,
                    "blockchain-id": this.config.subnet.blockchainId,
                    "vm": "evm",
                    "rpc-endpoint": {
                        "base-url": this.config.subnet.rpcUrl,
                        "query-parameters": {},
                        "http-headers": {}
                    },
                    "ws-endpoint": {
                        "base-url": this.config.subnet.wsUrl,
                        "query-parameters": {},
                        "http-headers": {}
                    },
                    "message-contracts": {
                        [addresses.subnet_TeleporterMessenger]: {
                            "message-format": "teleporter",
                            "settings": {
                                "reward-address": this.config.relayer.rewardAddress
                            }
                        }
                    }
                }
            ],
            "destination-blockchains": [
                {
                    "subnet-id": this.config.fuji.subnetId,
                    "blockchain-id": this.config.fuji.blockchainId,
                    "vm": "evm",
                    "rpc-endpoint": {
                        "base-url": this.config.fuji.rpcUrl,
                        "query-parameters": {},
                        "http-headers": {}
                    },
                    "kms-key-id": "",
                    "kms-aws-region": "",
                    "account-private-key": this.config.relayer.privateKey
                },
                {
                    "subnet-id": this.config.subnet.subnetId,
                    "blockchain-id": this.config.subnet.blockchainId,
                    "vm": "evm",
                    "rpc-endpoint": {
                        "base-url": this.config.subnet.rpcUrl,
                        "query-parameters": {},
                        "http-headers": {}
                    },
                    "kms-key-id": "",
                    "kms-aws-region": "",
                    "account-private-key": this.config.relayer.privateKey
                }
            ]
        };

        // Create relayer directory if it doesn't exist
        if (!fs.existsSync('relayer')) {
            fs.mkdirSync('relayer');
        }

        // Write configuration file
        const configPath = 'relayer/relayer-config.json';
        fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
        
        console.log(chalk.green('✅ Relayer configuration generated!'));
        console.log(chalk.gray(`Configuration saved to: ${configPath}`));
        
        return configPath;
    }

    async generateDockerConfig() {
        console.log(chalk.blue('\n🐳 Generating Docker Configuration...'));
        
        const dockerCompose = `version: '3.8'

services:
  icm-relayer:
    image: avaplatform/icm-relayer:latest
    container_name: icm-relayer
    restart: unless-stopped
    volumes:
      - ./relayer/relayer-config.json:/app/relayer-config.json:ro
      - ./relayer/storage:/app/storage
    command: ["--config-file", "/app/relayer-config.json"]
    environment:
      - LOG_LEVEL=info
    networks:
      - icm-network
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

networks:
  icm-network:
    driver: bridge

volumes:
  relayer-storage:
    driver: local
`;

        fs.writeFileSync('relayer/docker-compose.yml', dockerCompose);
        
        const dockerfile = `FROM avaplatform/icm-relayer:latest

# Copy configuration
COPY relayer-config.json /app/relayer-config.json

# Create storage directory
RUN mkdir -p /app/storage

# Set working directory
WORKDIR /app

# Expose any needed ports (if applicable)
# EXPOSE 8080

# Run the relayer
CMD ["--config-file", "/app/relayer-config.json"]
`;

        fs.writeFileSync('relayer/Dockerfile', dockerfile);
        
        console.log(chalk.green('✅ Docker configuration generated!'));
        console.log(chalk.gray('Files created:'));
        console.log(chalk.gray('  - relayer/docker-compose.yml'));
        console.log(chalk.gray('  - relayer/Dockerfile'));
    }

    async generateStartupScripts() {
        console.log(chalk.blue('\n📜 Generating Startup Scripts...'));
        
        // Create start script
        const startScript = `#!/bin/bash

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
`;

        fs.writeFileSync('scripts/start-relayer.sh', startScript);
        execSync('chmod +x scripts/start-relayer.sh');

        // Create docker start script
        const dockerStartScript = `#!/bin/bash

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
`;

        fs.writeFileSync('scripts/start-relayer-docker.sh', dockerStartScript);
        execSync('chmod +x scripts/start-relayer-docker.sh');

        // Create monitoring script
        const monitorScript = `#!/bin/bash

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
`;

        fs.writeFileSync('scripts/monitor-relayer.sh', monitorScript);
        execSync('chmod +x scripts/monitor-relayer.sh');
        
        console.log(chalk.green('✅ Startup scripts generated!'));
        console.log(chalk.gray('Scripts created:'));
        console.log(chalk.gray('  - scripts/start-relayer.sh'));
        console.log(chalk.gray('  - scripts/start-relayer-docker.sh'));
        console.log(chalk.gray('  - scripts/monitor-relayer.sh'));
    }

    async validateRelayerSetup() {
        console.log(chalk.blue('\n🔍 Validating Relayer Setup...'));
        
        const checks = [
            {
                name: 'Configuration file exists',
                check: () => fs.existsSync('relayer/relayer-config.json')
            },
            {
                name: 'Private key is set',
                check: () => !!this.config.relayer.privateKey && this.config.relayer.privateKey !== '0x0000000000000000000000000000000000000000000000000000000000000000'
            },
            {
                name: 'Fuji RPC connectivity',
                check: async () => {
                    try {
                        await this.providers.fuji.getBlockNumber();
                        return true;
                    } catch {
                        return false;
                    }
                }
            },
            {
                name: 'Subnet RPC connectivity',
                check: async () => {
                    try {
                        await this.providers.subnet.getBlockNumber();
                        return true;
                    } catch {
                        return false;
                    }
                }
            }
        ];

        for (const check of checks) {
            try {
                const result = typeof check.check === 'function' ? await check.check() : check.check;
                if (result) {
                    console.log(chalk.green(`✅ ${check.name}`));
                } else {
                    console.log(chalk.red(`❌ ${check.name}`));
                }
            } catch (error) {
                console.log(chalk.red(`❌ ${check.name}: ${error.message}`));
            }
        }
    }

    async showInstructions() {
        console.log(chalk.blue('\n📖 Next Steps'));
        console.log(chalk.yellow('=============='));
        
        console.log(chalk.white('\n🚀 Start the relayer:'));
        console.log(chalk.gray('  # Native binary:'));
        console.log(chalk.gray('  ./scripts/start-relayer.sh'));
        console.log(chalk.gray('  '));
        console.log(chalk.gray('  # With Docker:'));
        console.log(chalk.gray('  ./scripts/start-relayer-docker.sh'));
        
        console.log(chalk.white('\n📊 Monitor the relayer:'));
        console.log(chalk.gray('  ./scripts/monitor-relayer.sh'));
        console.log(chalk.gray('  '));
        console.log(chalk.gray('  # View live logs:'));
        console.log(chalk.gray('  tail -f relayer/relayer-storage/relayer.log'));
        
        console.log(chalk.white('\n🔄 Test cross-chain messaging:'));
        console.log(chalk.gray('  npm run register  # Send registration message'));
        console.log(chalk.gray('  npm run monitor   # Check if message was delivered'));
        
        console.log(chalk.white('\n⚙️  Configuration files:'));
        console.log(chalk.gray('  - relayer/relayer-config.json (main config)'));
        console.log(chalk.gray('  - relayer/docker-compose.yml (Docker setup)'));
        
        console.log(chalk.white('\n💡 Tips:'));
        console.log(chalk.gray('  - Relayer needs funds on both chains for gas'));
        console.log(chalk.gray('  - Monitor logs to ensure messages are being processed'));
        console.log(chalk.gray('  - Restart relayer if configuration changes'));
    }

    async setup() {
        console.log(chalk.bold.blue('🛠️  ICM Relayer Setup\n'));
        console.log(chalk.yellow('==================='));
        
        try {
            // Step 1: Download relayer binary
            await this.downloadRelayerBinary();
            
            // Step 2: Generate configuration
            await this.generateRelayerConfig();
            
            // Step 3: Generate Docker configuration
            await this.generateDockerConfig();
            
            // Step 4: Generate startup scripts
            await this.generateStartupScripts();
            
            // Step 5: Validate setup
            await this.validateRelayerSetup();
            
            // Step 6: Show instructions
            await this.showInstructions();
            
            console.log(chalk.bold.green('\n🎉 ICM Relayer Setup Complete!'));
            
        } catch (error) {
            console.error(chalk.red('\n❌ Relayer setup failed:'), error.message);
            process.exit(1);
        }
    }
}

// Show usage if help requested
if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(chalk.blue('ICM Relayer Setup Script'));
    console.log(chalk.white('\nThis script sets up an ICM relayer for cross-chain message delivery'));
    console.log(chalk.white('\nUsage:'));
    console.log(chalk.gray('  npm run setup-relayer'));
    console.log(chalk.white('\nWhat it does:'));
    console.log(chalk.gray('  • Downloads the latest ICM relayer binary'));
    console.log(chalk.gray('  • Generates relayer configuration'));
    console.log(chalk.gray('  • Creates Docker setup files'));
    console.log(chalk.gray('  • Generates startup scripts'));
    console.log(chalk.gray('  • Validates the setup'));
    process.exit(0);
}

// Main execution
if (require.main === module) {
    const setup = new ICMRelayerSetup();
    setup.setup().catch(console.error);
}

module.exports = ICMRelayerSetup; 