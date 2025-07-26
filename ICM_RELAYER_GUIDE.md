# ICM Relayer Setup and Operation Guide

## Overview

This guide covers setting up and running your own **ICM (Interchain Messaging) Relayer** for facilitating cross-chain communication between Avalanche L1s. The relayer is essential for delivering cross-chain messages in the ICTT system.

## 🔄 How ICM Relayers Work

As described in the [official ICTT documentation](https://build.avax.network/docs/cross-chain/interchain-token-transfer/overview), ICM enables cross-chain communication through a relayer-based system:

### Message Flow
1. **Message Creation** → Contract calls create ICM messages (e.g., `registerWithHome()`, `send()`)
2. **Warp Event Emission** → `SendWarpMessage` events are emitted on source chain
3. **Relayer Detection** → Relayers monitor chains for these events
4. **Signature Collection** → Relayers wait for validator signatures
5. **Message Delivery** → Relayers submit complete messages to destination chain
6. **Message Processing** → Destination `TeleporterMessenger` processes and executes

### Why Relayers are Essential
- **Asynchronous Communication**: Blockchains can't directly communicate
- **Security**: Warp messages require validator signatures for verification
- **Decentralization**: Anyone can run a relayer, creating a competitive market
- **Incentives**: Relayers can charge fees for message delivery

## 🚀 Quick Setup

```bash
# 1. Deploy your ICTT contracts first
npm run deploy

# 2. Set up the relayer
npm run setup-relayer

# 3. Start the relayer
npm run start-relayer

# 4. Monitor relayer status
npm run monitor-relayer
```

## 📋 Prerequisites

### Required Software
- **Node.js** (v16+)
- **Docker** (optional, for containerized deployment)
- **Curl** (for downloading relayer binary)

### Required Accounts
- **Funded wallet** on both chains (for gas fees)
- **ICTT contracts** already deployed

### Environment Configuration
Ensure your `.env` file includes relayer settings:

```bash
# Relayer Configuration
RELAYER_PRIVATE_KEY=0x...  # Can be same as DEPLOYER_PRIVATE_KEY
RELAYER_REWARD_ADDRESS=0x...  # Address to receive relayer rewards
RELAYER_LOG_LEVEL=info

# WebSocket URLs (auto-generated if not provided)
FUJI_WS_URL=wss://api.avax-test.network/ext/bc/C/ws
SUBNET_WS_URL=wss://your-subnet-ws-url

# Subnet ID (required)
SUBNET_ID=2ebCneCbwthjQ1rYT41nhd7M76Hc6YmosMAQrTFhBq8qeqh6tt
```

## 🛠️ Setup Process

### 1. Automated Setup

Our JavaScript setup script handles everything automatically:

```bash
npm run setup-relayer
```

**What it does:**
- ✅ Downloads the latest ICM relayer binary for your platform
- ✅ Generates relayer configuration based on your deployed contracts
- ✅ Creates Docker setup files
- ✅ Generates startup and monitoring scripts
- ✅ Validates the complete setup

### 2. Manual Setup (Alternative)

If you prefer manual setup:

<details>
<summary>Click to expand manual setup instructions</summary>

#### Download Relayer Binary
```bash
# For macOS (ARM64)
curl -L "https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-darwin-arm64" -o "icm-relayer"

# For macOS (x64)
curl -L "https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-darwin-amd64" -o "icm-relayer"

# For Linux (x64)
curl -L "https://github.com/ava-labs/icm/releases/latest/download/icm-relayer-linux-amd64" -o "icm-relayer"

chmod +x icm-relayer
```

#### Create Configuration File
```json
{
  "log-level": "info",
  "p-chain-api": {
    "base-url": "https://api.avax-test.network"
  },
  "info-api": {
    "base-url": "https://api.avax-test.network"
  },
  "storage-location": "./relayer-storage",
  "source-blockchains": [
    {
      "subnet-id": "11111111111111111111111111111111LpoYY",
      "blockchain-id": "0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "https://api.avax-test.network/ext/bc/C/rpc"
      },
      "ws-endpoint": {
        "base-url": "wss://api.avax-test.network/ext/bc/C/ws"
      },
      "message-contracts": {
        "YOUR_FUJI_TELEPORTER_MESSENGER": {
          "message-format": "teleporter",
          "settings": {
            "reward-address": "YOUR_REWARD_ADDRESS"
          }
        }
      }
    },
    {
      "subnet-id": "YOUR_SUBNET_ID",
      "blockchain-id": "YOUR_SUBNET_BLOCKCHAIN_ID",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "YOUR_SUBNET_RPC_URL"
      },
      "message-contracts": {
        "YOUR_SUBNET_TELEPORTER_MESSENGER": {
          "message-format": "teleporter",
          "settings": {
            "reward-address": "YOUR_REWARD_ADDRESS"
          }
        }
      }
    }
  ],
  "destination-blockchains": [
    {
      "subnet-id": "11111111111111111111111111111111LpoYY",
      "blockchain-id": "0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "https://api.avax-test.network/ext/bc/C/rpc"
      },
      "account-private-key": "YOUR_PRIVATE_KEY"
    },
    {
      "subnet-id": "YOUR_SUBNET_ID", 
      "blockchain-id": "YOUR_SUBNET_BLOCKCHAIN_ID",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "YOUR_SUBNET_RPC_URL"
      },
      "account-private-key": "YOUR_PRIVATE_KEY"
    }
  ]
}
```

</details>

## 🚀 Running the Relayer

### Option 1: Native Binary

```bash
# Start relayer
npm run start-relayer

# Or manually:
./relayer/icm-relayer --config-file relayer/relayer-config.json
```

### Option 2: Docker

```bash
# Start with Docker
npm run start-relayer-docker

# Or manually:
cd relayer
docker-compose up -d

# View logs
docker-compose logs -f icm-relayer

# Stop relayer
docker-compose down
```

### Option 3: Docker Build

```bash
# Build and run custom Docker image
cd relayer
docker build -t my-icm-relayer .
docker run -d --name icm-relayer my-icm-relayer
```

## 📊 Monitoring Your Relayer

### Real-time Monitoring

```bash
# Quick status check
npm run monitor-relayer

# View live logs (native)
tail -f relayer/relayer-storage/relayer.log

# View live logs (Docker)
docker-compose logs -f icm-relayer
```

### What to Monitor

**✅ Successful Operation Indicators:**
- Messages being detected and processed
- Successful signature collection
- Message delivery confirmations
- No error messages in logs

**⚠️ Warning Signs:**
- Connection errors to RPC endpoints
- Insufficient gas/funds warnings
- Signature collection timeouts
- Message delivery failures

### Monitoring with JavaScript Scripts

```bash
# Check cross-chain message delivery
npm run monitor

# Monitor registration completion
npm run monitor -- --continuous
```

## 🔧 Configuration Options

### Key Configuration Parameters

| Parameter | Description | Example |
|-----------|-------------|---------|
| `log-level` | Logging verbosity | `info`, `debug`, `warn` |
| `storage-location` | Local storage path | `./relayer-storage` |
| `process-missed-blocks` | Process historical blocks | `false` (recommended) |
| `reward-address` | Address for relayer rewards | Your wallet address |

### Network-Specific Settings

**Source Blockchains** (Monitor for messages):
- Must include all chains you want to relay FROM
- Requires RPC and WebSocket endpoints
- Specify TeleporterMessenger contracts to monitor

**Destination Blockchains** (Deliver messages to):
- Must include all chains you want to relay TO
- Requires funded private key for transaction submission
- RPC endpoint for message delivery

### Advanced Configuration

**Fee Collection:**
```json
"settings": {
  "reward-address": "0xYourAddress",
  "max-fee": "1000000000000000000"  // 1 token
}
```

**Custom Storage:**
```json
"storage-location": "/var/lib/icm-relayer",
"process-missed-blocks": true
```

## 💰 Economics and Fees

### Relayer Costs
- **Gas Fees**: Paid on destination chains for message delivery
- **Server Costs**: Running the relayer infrastructure
- **Monitoring**: Tools and alerts for uptime

### Revenue Sources
- **ICM Message Fees**: Specified by users when sending messages
- **Priority Delivery**: Higher fees for faster processing
- **Service Level Agreements**: Premium services

### Fee Structure Example
```javascript
// User specifying fee when sending message
const feeInfo = {
  feeTokenAddress: "0xTokenAddress",  // ERC20 token for fee
  amount: ethers.parseEther("0.1")    // 0.1 tokens
};

await erc20TokenHome.send(sendInput, amount, { feeInfo });
```

## 🔍 Troubleshooting

### Common Issues

**1. Relayer Not Starting**
```bash
# Check configuration
cat relayer/relayer-config.json

# Verify binary permissions
ls -la relayer/icm-relayer

# Check logs
tail -20 relayer/relayer-storage/relayer.log
```

**2. Messages Not Being Delivered**
```bash
# Check message nonces
npm run monitor

# Verify relayer balance
# Relayer needs gas on destination chains

# Check network connectivity
curl -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' \
  $FUJI_RPC_URL
```

**3. Configuration Errors**
```bash
# Validate JSON
cat relayer/relayer-config.json | jq .

# Check contract addresses
npm run monitor
```

**4. Docker Issues**
```bash
# Check container status
docker ps | grep icm-relayer

# View container logs
docker logs icm-relayer

# Restart container
docker restart icm-relayer
```

### Debug Mode

Enable verbose logging:
```json
{
  "log-level": "debug"
}
```

Check specific message delivery:
```bash
# Look for message ID in logs
grep "message-id-here" relayer/relayer-storage/relayer.log
```

## 🏢 Production Deployment

### Infrastructure Requirements

**Minimum Requirements:**
- 2 CPU cores
- 4GB RAM
- 50GB SSD storage
- Stable internet connection

**Recommended Setup:**
- 4+ CPU cores
- 8GB+ RAM
- 100GB+ SSD storage
- Redundant internet connections
- Monitoring and alerting

### High Availability

**Multiple Relayer Strategy:**
```bash
# Run multiple relayers for redundancy
# They can operate on the same messages safely
./relayer/icm-relayer --config-file config1.json &
./relayer/icm-relayer --config-file config2.json &
```

**Load Balancing:**
```yaml
# docker-compose.yml with multiple instances
version: '3.8'
services:
  icm-relayer-1:
    image: avaplatform/icm-relayer:latest
    # ... configuration
  icm-relayer-2:
    image: avaplatform/icm-relayer:latest
    # ... configuration
```

### Security Best Practices

**Private Key Management:**
- Use dedicated relayer accounts
- Implement key rotation
- Consider hardware security modules (HSM)
- Monitor account balances

**Network Security:**
- Run relayers in secure environments
- Use VPNs for RPC connections
- Implement firewalls and access controls
- Regular security audits

### Monitoring and Alerts

**Key Metrics to Monitor:**
- Message throughput and latency
- Success/failure rates
- Account balances
- System resources (CPU, memory, disk)
- Network connectivity

**Alerting Setup:**
```bash
# Example alert script
#!/bin/bash
BALANCE=$(cast balance --rpc-url $FUJI_RPC_URL $RELAYER_ADDRESS)
if [ "$BALANCE" -lt "1000000000000000000" ]; then
  echo "Low balance alert: $BALANCE" | mail -s "Relayer Alert" admin@yourcompany.com
fi
```

## 📚 Integration Examples

### With ICTT System

```javascript
// Send message with relayer fee
const feeInfo = {
  feeTokenAddress: ethers.ZeroAddress,  // Native token fee
  amount: ethers.parseEther("0.01")     // 0.01 AVAX
};

// Execute transfer with fee
await nativeTokenRemote.registerWithHome(feeInfo);
```

### Custom Message Types

```solidity
// Custom contract using Teleporter
contract MyCustomContract {
    function sendCustomMessage(
        bytes32 destinationBlockchainID,
        address destinationAddress,
        bytes calldata message
    ) external {
        teleporterMessenger.sendCrossChainMessage(
            TeleporterMessageInput({
                destinationBlockchainID: destinationBlockchainID,
                destinationAddress: destinationAddress,
                feeInfo: TeleporterFeeInfo({
                    feeTokenAddress: address(0),
                    amount: 0
                }),
                requiredGasLimit: 100000,
                allowedRelayerRewardRecipient: address(0),
                message: message
            })
        );
    }
}
```

## 🎯 Best Practices

### Operational Excellence
1. **Monitor Continuously**: Set up alerts for failures
2. **Maintain Balances**: Keep sufficient gas on all chains
3. **Update Regularly**: Use latest relayer versions
4. **Backup Configuration**: Store configs securely
5. **Test Thoroughly**: Validate in staging environments

### Performance Optimization
1. **WebSocket Connections**: Use WSS for real-time updates
2. **Parallel Processing**: Run multiple relayer instances
3. **Resource Allocation**: Scale based on message volume
4. **Network Optimization**: Use high-performance RPC providers

### Security Measures
1. **Least Privilege**: Minimal permissions for relayer accounts
2. **Regular Audits**: Review configurations and access
3. **Incident Response**: Plan for security events
4. **Compliance**: Follow regulatory requirements

## 📖 Additional Resources

### Official Documentation
- [ICM Documentation](https://docs.avax.network/cross-chain)
- [ICTT Overview](https://build.avax.network/docs/cross-chain/interchain-token-transfer/overview)
- [Teleporter Documentation](https://docs.avax.network/subnets/teleporter)

### Community Resources
- [Avalanche Discord](https://chat.avax.network/)
- [ICM GitHub Repository](https://github.com/ava-labs/icm)
- [ICTT GitHub Repository](https://github.com/ava-labs/icm-contracts)

### Support Channels
- [GitHub Issues](https://github.com/ava-labs/icm/issues)
- [Developer Forum](https://forum.avax.network/)
- [Technical Support](https://support.avax.network/)

---

## 🎉 Success Indicators

Your relayer is working correctly when:

✅ **Messages are being processed** - Check logs for "processing message" entries
✅ **Cross-chain transfers complete** - Use `npm run monitor` to verify
✅ **No error messages** - Clean logs without connection or processing errors
✅ **Balanced economics** - Fee revenue covers operational costs
✅ **High uptime** - Relayer stays connected and operational

Remember: A well-configured relayer is essential for the ICTT system to function properly. It's the bridge that makes cross-chain communication possible! 