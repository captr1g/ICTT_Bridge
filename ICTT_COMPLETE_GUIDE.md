# Complete Guide: ICTT Deployment, Testing & Relayer Setup

## Table of Contents
1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Deployment Process](#deployment-process)
4. [Testing Procedures](#testing-procedures)
5. [Understanding Relayers](#understanding-relayers)
6. [Relayer Setup Guide](#relayer-setup-guide)
7. [Monitoring & Troubleshooting](#monitoring--troubleshooting)
8. [Complete Reference](#complete-reference)

---

## Overview

This guide documents the complete process of deploying **Avalanche Interchain Token Transfer (ICTT)** infrastructure between **Fuji C-Chain** and **Ulalo Subnet**, including comprehensive testing and relayer configuration.

### What We Built
- **ERC20 to Native AVAX Bridge**: Bridge ERC-20 tokens from Fuji C-Chain to native AVAX tokens on Ulalo Subnet
- **Cross-Chain Messaging**: ICM (Interchain Messaging) infrastructure for reliable message delivery
- **Monitoring System**: Real-time tracking of cross-chain operations

### Architecture Overview
```
Fuji C-Chain                    Ulalo Subnet
┌─────────────────┐           ┌─────────────────┐
│ TeleporterRegistry │       │ TeleporterRegistry │
│ TeleporterMessenger│  ICM  │ TeleporterMessenger│
│ ERC20 Token      │ <---> │ NativeTokenRemote │
│ ERC20TokenHome   │       │ (AVAX tokens)    │
└─────────────────┘           └─────────────────┘
```

---

## Prerequisites

### Required Tools
```bash
# Install Foundry
curl -L https://foundry.paradigm.xyz | bash
foundryup

# Install Go (for relayer)
brew install go

# Install Git and initialize submodules
git submodule update --init --recursive

# Build contracts
forge build
```

### Network Access
- **Fuji C-Chain**: Public testnet access
- **Ulalo Subnet**: Custom subnet with RPC endpoint
- **Funded Wallet**: Test AVAX on both networks

### Environment Setup
```bash
# Copy environment template
cp env.example .env

# Configure your .env file with:
# - RPC URLs for both networks
# - Private key with funds
# - Network-specific blockchain IDs
```

---

## Deployment Process

### Step 1: Environment Configuration

**Key Parameters Identified:**
```bash
# Network Configuration
FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc
FUJI_CHAIN_ID=43113
FUJI_BLOCKCHAIN_ID=0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5

SUBNET_RPC_URL=https://rpc.ulalo.xyz/34CjKI4QNj4VJKuT12/ext/bc/WxJtVSojQ1LpPguqJCq45NZutD8T8aZpnnAZTZyfPkNKrsjye/rpc
SUBNET_CHAIN_ID=237776
SUBNET_BLOCKCHAIN_ID=0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3
```

**How Blockchain IDs Were Retrieved:**
```bash
# Query the Warp precompile for blockchain ID
cast call --rpc-url $RPC_URL 0x0200000000000000000000000000000000000005 "getBlockchainID()"
```

### Step 2: Contract Deployment Order

**Critical Deployment Sequence:**

1. **TeleporterRegistry** (Both Chains)
   ```bash
   # Deploy with initial TeleporterMessenger entry
   forge create contracts/teleporter/registry/TeleporterRegistry.sol:TeleporterRegistry \
     --rpc-url $RPC_URL --private-key $PRIVATE_KEY --broadcast \
     --constructor-args "[(1,$TELEPORTER_MESSENGER_ADDRESS)]"
   ```

2. **TeleporterMessenger** (Both Chains)
   ```bash
   # Deploy without constructor arguments
   forge create contracts/teleporter/TeleporterMessenger.sol:TeleporterMessenger \
     --rpc-url $RPC_URL --private-key $PRIVATE_KEY --broadcast
   ```

3. **ERC20 Token** (Fuji C-Chain)
   ```bash
   # Deploy test token with 18 decimals
   forge create contracts/ictt/mocks/ExampleERC20Decimals.sol:ExampleERC20Decimals \
     --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY --broadcast \
     --constructor-args 18
   ```

4. **ERC20TokenHome** (Fuji C-Chain)
   ```bash
   # Deploy home contract for ERC20 tokens
   forge create contracts/ictt/TokenHome/ERC20TokenHome.sol:ERC20TokenHome \
     --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY --broadcast \
     --constructor-args $REGISTRY $MANAGER $MIN_VERSION $TOKEN_ADDRESS $DECIMALS
   ```

5. **NativeTokenRemote** (Subnet)
   ```bash
   # Deploy remote contract for native AVAX tokens
   forge create contracts/ictt/TokenRemote/NativeTokenRemote.sol:NativeTokenRemote \
     --rpc-url $SUBNET_RPC_URL --private-key $PRIVATE_KEY --broadcast \
     --constructor-args "($SETTINGS)" "AVAX" $INITIAL_RESERVE 0
   ```

### Step 3: Contract Initialization

**Initialize TeleporterMessenger Blockchain IDs:**
```bash
# Initialize on Fuji
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $FUJI_TELEPORTER_MESSENGER "initializeBlockchainID()"

# Initialize on Subnet
cast send --rpc-url $SUBNET_RPC_URL --private-key $PRIVATE_KEY \
  $SUBNET_TELEPORTER_MESSENGER "initializeBlockchainID()"
```

**Why This Step is Critical:**
- TeleporterMessenger needs to know its blockchain ID for message routing
- Blockchain ID is retrieved from the Warp precompile during initialization
- Required before any cross-chain messaging can occur

### Step 4: Contract Registration

This is the most critical step that enables cross-chain communication between contracts.

#### 4A: TeleporterMessenger Registration with TeleporterRegistry

**Already completed during deployment** - TeleporterMessenger addresses were passed to TeleporterRegistry constructors:
```bash
# This was done during deployment:
# TeleporterRegistry constructor received: [(1, TeleporterMessenger_address)]
```

**Verify Registration:**
```bash
# Check Fuji TeleporterMessenger is registered
cast call --rpc-url $FUJI_RPC_URL $FUJI_TELEPORTER_REGISTRY \
  "getAddressFromVersion(uint256)" 1

# Check Subnet TeleporterMessenger is registered  
cast call --rpc-url $SUBNET_RPC_URL $SUBNET_TELEPORTER_REGISTRY \
  "getAddressFromVersion(uint256)" 1
```

#### 4B: Blockchain ID Registration (Cross-Chain Awareness)

**Initialize Blockchain IDs:**
```bash
# Initialize on Fuji (gets blockchain ID from Warp precompile)
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $FUJI_TELEPORTER_MESSENGER "initializeBlockchainID()"

# Initialize on Subnet (gets blockchain ID from Warp precompile)
cast send --rpc-url $SUBNET_RPC_URL --private-key $PRIVATE_KEY \
  $SUBNET_TELEPORTER_MESSENGER "initializeBlockchainID()"
```

**Verify Blockchain IDs:**
```bash
# Check Fuji TeleporterMessenger knows its blockchain ID
FUJI_CHAIN_ID=$(cast call --rpc-url $FUJI_RPC_URL $FUJI_TELEPORTER_MESSENGER "blockchainID()")
echo "Fuji blockchain ID: $FUJI_CHAIN_ID"

# Check Subnet TeleporterMessenger knows its blockchain ID  
SUBNET_CHAIN_ID=$(cast call --rpc-url $SUBNET_RPC_URL $SUBNET_TELEPORTER_MESSENGER "blockchainID()")
echo "Subnet blockchain ID: $SUBNET_CHAIN_ID"
```

#### 4C: ICTT Contract Registration (TokenHome ↔ TokenRemote)

**Step 1: Register TokenRemote with TokenHome (Cross-Chain Message)**
```bash
# From NativeTokenRemote (Subnet) to ERC20TokenHome (Fuji)
cast send --rpc-url $SUBNET_RPC_URL --private-key $PRIVATE_KEY \
  $NATIVE_TOKEN_REMOTE "registerWithHome((address,uint256))" \
  "(0x0000000000000000000000000000000000000000,0)"
```

**What This Command Does:**
- **Function**: `registerWithHome(TeleporterFeeInfo memory feeInfo)`
- **Parameters**: 
  - `feeInfo.feeTokenAddress`: `0x0000000000000000000000000000000000000000` (no fee)
  - `feeInfo.amount`: `0` (no fee amount)
- **Action**: Sends cross-chain message to ERC20TokenHome with registration data

**Step 2: Monitor Cross-Chain Message Delivery**
```bash
# Check if message was sent (nonce should increment)
SUBNET_NONCE=$(cast call --rpc-url $SUBNET_RPC_URL $SUBNET_TELEPORTER_MESSENGER "messageNonce()")
echo "Messages sent from Subnet: $(cast --to-dec $SUBNET_NONCE)"

# Wait for relayer to process (1-5 minutes)
# Use monitoring script:
./scripts/monitor_relayer.sh
```

**Step 3: Verify Registration Completed**
```bash
# Check if ERC20TokenHome recognizes NativeTokenRemote
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN_HOME \
  "getCollateralNeeded(bytes32,address)" \
  $SUBNET_BLOCKCHAIN_ID \
  $NATIVE_TOKEN_REMOTE

# Success: Returns collateral amount (e.g., "1000000000000000000")
# Failure: Returns error "TokenHome: remote not registered"
```

#### 4D: Complete Registration Verification

**Verify All Registrations Are Complete:**
```bash
echo "=== REGISTRATION VERIFICATION ==="

# 1. TeleporterMessenger ↔ TeleporterRegistry
echo "1. Fuji TeleporterMessenger in Registry:"
cast call --rpc-url $FUJI_RPC_URL $FUJI_TELEPORTER_REGISTRY "getAddressFromVersion(uint256)" 1

echo "2. Subnet TeleporterMessenger in Registry:"  
cast call --rpc-url $SUBNET_RPC_URL $SUBNET_TELEPORTER_REGISTRY "getAddressFromVersion(uint256)" 1

# 2. Blockchain ID awareness
echo "3. Fuji TeleporterMessenger blockchain ID:"
cast call --rpc-url $FUJI_RPC_URL $FUJI_TELEPORTER_MESSENGER "blockchainID()"

echo "4. Subnet TeleporterMessenger blockchain ID:"
cast call --rpc-url $SUBNET_RPC_URL $SUBNET_TELEPORTER_MESSENGER "blockchainID()"

# 3. ICTT Contract registration
echo "5. NativeTokenRemote → ERC20TokenHome registration:"
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN_HOME \
  "getCollateralNeeded(bytes32,address)" $SUBNET_BLOCKCHAIN_ID $NATIVE_TOKEN_REMOTE

echo "=== ALL REGISTRATIONS COMPLETE ==="
```

**Registration Flow Summary:**
1. **TeleporterRegistry** ← **TeleporterMessenger** (via constructor)
2. **TeleporterMessenger** ← **Blockchain ID** (via Warp precompile)  
3. **ERC20TokenHome** ← **NativeTokenRemote** (via cross-chain message)
4. **ICM Relayer** delivers the registration message
5. **Cross-chain transfers** are now enabled

**Visual Registration Flow:**
```
DEPLOYMENT PHASE:
Fuji C-Chain                     Ulalo Subnet
┌─────────────────┐             ┌─────────────────┐
│ TeleporterRegistry │         │ TeleporterRegistry │
│ constructor(      │         │ constructor(      │
│   [(1, Messenger)]│         │   [(1, Messenger)]│
│ )                 │         │ )                 │
├─────────────────┤             ├─────────────────┤
│ TeleporterMessenger│         │ TeleporterMessenger│
│ (registered ✓)   │         │ (registered ✓)   │
└─────────────────┘             └─────────────────┘

INITIALIZATION PHASE:
┌─────────────────┐             ┌─────────────────┐
│ TeleporterMessenger│         │ TeleporterMessenger│
│ .initializeBlockchainID()│   │ .initializeBlockchainID()│
│ ↓                │         │ ↓                │
│ blockchainID =   │         │ blockchainID =   │
│ 0x7fc93d85...    │         │ 0x4403677c...    │
└─────────────────┘             └─────────────────┘

CROSS-CHAIN REGISTRATION:
┌─────────────────┐             ┌─────────────────┐
│ ERC20TokenHome   │             │ NativeTokenRemote│
│                 │ <───ICM───  │ .registerWithHome()│
│ (waits for      │   relayer   │ (sends message) │
│  registration)  │             │                 │
└─────────────────┘             └─────────────────┘

FINAL STATE:
┌─────────────────┐             ┌─────────────────┐
│ ERC20TokenHome   │             │ NativeTokenRemote│
│ - knows about   │ <─────────> │ - registered ✓   │
│   NativeTokenRemote│             │ - can transfer   │
│ - ready for     │             │   tokens         │
│   transfers ✓   │             │                 │
└─────────────────┘             └─────────────────┘
```

**Registration Types Explained:**

1. **Contract-to-Registry Registration** (Local, during deployment):
   - `TeleporterRegistry` constructor receives `TeleporterMessenger` address
   - Enables versioned Teleporter upgrades
   - No cross-chain communication needed

2. **Blockchain ID Registration** (Local, via precompile):
   - `TeleporterMessenger.initializeBlockchainID()` calls Warp precompile
   - Gets unique blockchain identifier for message routing
   - Required for cross-chain message validation

3. **Cross-Chain Contract Registration** (Remote, via ICM):
   - `NativeTokenRemote.registerWithHome()` sends cross-chain message
   - Contains collateral requirements and token information
   - Requires ICM relayer to deliver message
   - Enables bidirectional token transfers

**Critical Registration Dependencies:**
- TeleporterMessenger must be registered with TeleporterRegistry before ICTT contracts can use it
- Blockchain IDs must be initialized before cross-chain messaging works
- TokenRemote must register with TokenHome before any token transfers
- ICM relayer must be running to deliver cross-chain registration messages

---

## Testing Procedures

### Phase 1: Infrastructure Testing

**1. Contract Deployment Verification**
```bash
# Check contract bytecode exists
cast code --rpc-url $FUJI_RPC_URL $CONTRACT_ADDRESS

# Verify contract initialization
cast call --rpc-url $FUJI_RPC_URL $TELEPORTER_MESSENGER "blockchainID()"
```

**2. Token Operations Testing**
```bash
# Check token balance
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN "balanceOf(address)" $WALLET

# Test token approval
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $ERC20_TOKEN "approve(address,uint256)" $TOKEN_HOME 1000000000000000000
```

**3. Registry Verification**
```bash
# Verify TeleporterMessenger is registered
cast call --rpc-url $FUJI_RPC_URL $TELEPORTER_REGISTRY \
  "getAddressFromVersion(uint256)" 1
```

### Phase 2: Cross-Chain Messaging Testing

**1. Registration Message Monitoring**
```bash
# Check message was sent (look for SendWarpMessage event)
cast receipt --rpc-url $SUBNET_RPC_URL $REGISTRATION_TX_HASH

# Monitor for message delivery on destination
cast logs --rpc-url $FUJI_RPC_URL \
  --from-block recent --address $FUJI_TELEPORTER_MESSENGER
```

**2. Registration Status Verification**
```bash
# Check if registration completed
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN_HOME \
  "getCollateralNeeded(bytes32,address)" $SUBNET_BLOCKCHAIN_ID $NATIVE_TOKEN_REMOTE
```

### Phase 3: Token Transfer Testing

**1. Add Collateral**
```bash
# Add required collateral before transfers
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $ERC20_TOKEN_HOME "addCollateral(bytes32,address,uint256)" \
  $SUBNET_BLOCKCHAIN_ID $NATIVE_TOKEN_REMOTE 10000000000000000000
```

**2. Execute Cross-Chain Transfer**
```bash
# Send ERC20 tokens from Fuji to Subnet (as native AVAX)
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $ERC20_TOKEN_HOME "send((bytes32,address,uint256,uint256,address,address),uint256)" \
  "($SUBNET_BLOCKCHAIN_ID,$RECIPIENT,1000000000000000000,0,0x0000000000000000000000000000000000000000,0x0000000000000000000000000000000000000000)" \
  1000000000000000000
```

**3. Balance Verification**
```bash
# Check balances after transfer
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN "balanceOf(address)" $WALLET
cast call --rpc-url $SUBNET_RPC_URL $NATIVE_TOKEN_REMOTE "balanceOf(address)" $WALLET
```

---

## Understanding Relayers

### What is a Relayer?

A **relayer** is a critical off-chain component that facilitates cross-chain communication in the ICM (Interchain Messaging) protocol. It acts as a bridge between different blockchain networks.

### Why Relayers are Essential

**1. Cross-Chain Message Delivery**
- Blockchains cannot directly communicate with each other
- Relayers monitor source chains for outgoing messages
- They submit these messages to destination chains
- Enable trustless cross-chain communication

**2. Warp Message Processing**
- ICM uses Avalanche's Warp messaging for cross-chain communication
- Warp messages require validator signatures for security
- Relayers collect signatures and deliver complete messages

**3. Economic Incentives**
- Relayers can charge fees for message delivery
- Competitive market ensures reliable service
- Users can specify fees and allowed relayers

### How Relayers Work

```
Source Chain                Relayer                 Destination Chain
┌─────────────┐           ┌─────────────┐         ┌─────────────┐
│ Send Message│──────────>│ Monitor     │         │             │
│ (Warp Event)│           │ Collect Sigs│         │             │
│             │           │ Relay Msg   │────────>│ Receive Msg │
│             │           │             │         │ Process     │
└─────────────┘           └─────────────┘         └─────────────┘
```

**Step-by-Step Process:**
1. **Message Creation**: Contract calls TeleporterMessenger.sendCrossChainMessage()
2. **Warp Event**: IWarpMessenger emits SendWarpMessage event
3. **Relayer Detection**: Relayer monitors for these events
4. **Signature Collection**: Relayer waits for validator signatures
5. **Message Delivery**: Relayer submits message to destination chain
6. **Processing**: Destination TeleporterMessenger processes message

### Types of Relayers

**1. Public Relayers**
- Run by third parties
- Charge fees for service
- Competitive market

**2. Private Relayers**
- Run by project teams
- Custom configuration
- Full control over delivery

**3. Protocol Relayers**
- Built into dApps
- Automatic message delivery
- Seamless user experience

---

## Relayer Setup Guide

### Option 1: Using Existing ICM Relayers

**For Testnets (Recommended for Development):**
```bash
# Fuji testnet typically has public relayers running
# Check Avalanche Discord for current relayer status
# Messages are usually processed within 1-5 minutes
```

**Monitoring Relayer Activity:**
```bash
# Use our monitoring script
./scripts/monitor_relayer.sh

# Manual status check
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN_HOME \
  "getCollateralNeeded(bytes32,address)" $SUBNET_BLOCKCHAIN_ID $NATIVE_TOKEN_REMOTE
```

### Option 2: Setting Up Your Own Relayer

**1. Install ICM Relayer**
```bash
# Clone ICM repository
git clone https://github.com/ava-labs/icm

# Build relayer
cd icm/cmd/icm-relayer
go build -o icm-relayer

# Or download pre-built binary
# Check releases at: https://github.com/ava-labs/icm/releases
```

**2. Create Relayer Configuration**
```json
{
  "log-level": "info",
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
      "subnet-id": "11111111111111111111111111111111LpoYY",
      "blockchain-id": "0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "https://api.avax-test.network/ext/bc/C/rpc",
        "query-parameters": {},
        "http-headers": {}
      },
      "ws-endpoint": {
        "base-url": "wss://api.avax-test.network/ext/bc/C/ws",
        "query-parameters": {},
        "http-headers": {}
      },
      "message-contracts": {
        "0x5899401fAaF1de41cAc5e482e69ad9a6118bDd97": {
          "message-format": "teleporter",
          "settings": {
            "reward-address": "0x5548b799EFA78555bb64c6D2497d59bE8cc63eaB"
          }
        }
      }
    },
    {
      "subnet-id": "YOUR_SUBNET_ID",
      "blockchain-id": "0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "https://rpc.ulalo.xyz/34CjKI4QNj4VJKuT12/ext/bc/WxJtVSojQ1LpPguqJCq45NZutD8T8aZpnnAZTZyfPkNKrsjye/rpc",
        "query-parameters": {},
        "http-headers": {}
      },
      "message-contracts": {
        "0x151dAc3FFe47AE025DCf0Aa52674411Bb13DC3Ab": {
          "message-format": "teleporter",
          "settings": {
            "reward-address": "0x5548b799EFA78555bb64c6D2497d59bE8cc63eaB"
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
        "base-url": "https://api.avax-test.network/ext/bc/C/rpc",
        "query-parameters": {},
        "http-headers": {}
      },
      "kms-key-id": "",
      "kms-aws-region": "",
      "account-private-key": "YOUR_PRIVATE_KEY_FOR_FUJI"
    },
    {
      "subnet-id": "YOUR_SUBNET_ID",
      "blockchain-id": "0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3",
      "vm": "evm",
      "rpc-endpoint": {
        "base-url": "https://rpc.ulalo.xyz/34CjKI4QNj4VJKuT12/ext/bc/WxJtVSojQ1LpPguqJCq45NZutD8T8aZpnnAZTZyfPkNKrsjye/rpc",
        "query-parameters": {},
        "http-headers": {}
      },
      "kms-key-id": "",
      "kms-aws-region": "",
      "account-private-key": "YOUR_PRIVATE_KEY_FOR_SUBNET"
    }
  ]
}
```

**3. Run the Relayer**
```bash
# Start relayer with configuration
./icm-relayer --config-file relayer-config.json

# Run in background
nohup ./icm-relayer --config-file relayer-config.json > relayer.log 2>&1 &
```

**4. Monitor Relayer Logs**
```bash
# Watch relayer activity
tail -f relayer.log

# Check for specific events
grep "Relaying message" relayer.log
```

### Option 3: Docker Deployment

**1. Create Docker Compose File**
```yaml
version: '3.8'
services:
  icm-relayer:
    image: avaplatform/icm-relayer:latest
    volumes:
      - ./relayer-config.json:/config.json
      - ./relayer-storage:/storage
    command: --config-file /config.json
    restart: unless-stopped
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

**2. Deploy with Docker**
```bash
# Start relayer
docker-compose up -d

# Check logs
docker-compose logs -f icm-relayer
```

---

## Monitoring & Troubleshooting

### Monitoring Tools Created

**1. Comprehensive Dashboard**
```bash
# Full status check
./scripts/monitor_relayer.sh
```

**2. Quick Status Commands**
```bash
# Check registration status
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN_HOME \
  "getCollateralNeeded(bytes32,address)" $SUBNET_BLOCKCHAIN_ID $NATIVE_TOKEN_REMOTE

# Check message nonces
cast call --rpc-url $SUBNET_RPC_URL $SUBNET_TELEPORTER_MESSENGER "messageNonce()"
cast call --rpc-url $FUJI_RPC_URL $FUJI_TELEPORTER_MESSENGER "messageNonce()"
```

**3. Event Monitoring**
```bash
# Monitor for cross-chain events
cast logs --rpc-url $FUJI_RPC_URL \
  --from-block recent \
  --address $FUJI_TELEPORTER_MESSENGER \
  "topic0=0x1eb9d8a554cbec4c49b3b22ae5eaaa4573bcb42d1e6ae59c8b5e640e9b5f8f68"
```

### Common Issues and Solutions

**1. Registration Not Completing**
```bash
# Symptoms: getCollateralNeeded returns error
# Cause: Relayer not processing messages
# Solution: 
# - Check relayer is running
# - Verify relayer configuration
# - Check validator set is signing messages
```

**2. Transfer Transactions Reverting**
```bash
# Symptoms: "TokenHome: remote not registered"
# Cause: Registration not complete
# Solution: Wait for registration or add manual collateral
```

**3. High Gas Costs**
```bash
# Symptoms: Failed to estimate gas
# Cause: Complex cross-chain operations
# Solution: Increase gas limits in transactions
```

**4. Message Delivery Delays**
```bash
# Symptoms: Messages taking >10 minutes
# Cause: Relayer issues or network congestion
# Solution: 
# - Check relayer logs
# - Verify sufficient validator signatures
# - Consider running dedicated relayer
```

### Debugging Commands

**Check Contract State**
```bash
# Verify contract deployment
cast code --rpc-url $RPC_URL $CONTRACT_ADDRESS

# Check contract function availability
cast call --rpc-url $RPC_URL $CONTRACT_ADDRESS "FUNCTION_NAME()"

# Get transaction details
cast receipt --rpc-url $RPC_URL $TX_HASH
```

**Monitor Network Activity**
```bash
# Current block numbers
cast block-number --rpc-url $FUJI_RPC_URL
cast block-number --rpc-url $SUBNET_RPC_URL

# Recent block information
cast block --rpc-url $RPC_URL latest
```

---

## Complete Reference

### Deployed Contract Addresses

**Fuji C-Chain:**
```
TeleporterRegistry:   0x621FE9991ca8DFD757767d9D336dB40c31cBb8e5
TeleporterMessenger:  0x5899401fAaF1de41cAc5e482e69ad9a6118bDd97
ERC20 Token:          0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781
ERC20TokenHome:       0x0d31E3B13d3696BEfd20b2036199679f8a62EB70
```

**Ulalo Subnet:**
```
TeleporterRegistry:   0xC6Aa0c8b146c81aBE51a04311E2D5817CAaaAf80
TeleporterMessenger:  0x151dAc3FFe47AE025DCf0Aa52674411Bb13DC3Ab
NativeTokenRemote:    0xa76966E6BF483EbAe1ce7838E642e6D95748C2C2
```

### Network Configuration

**Blockchain IDs:**
```
Fuji C-Chain: 0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5
Ulalo Subnet: 0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3
```

**RPC Endpoints:**
```
Fuji C-Chain: https://api.avax-test.network/ext/bc/C/rpc
Ulalo Subnet: https://rpc.ulalo.xyz/34CjKI4QNj4VJKuT12/ext/bc/WxJtVSojQ1LpPguqJCq45NZutD8T8aZpnnAZTZyfPkNKrsjye/rpc
```

### Key Transactions

**Registration Transaction:**
```
Hash: 0xac5130c83a7534afa29bca133c168be51197683072157254801687308f4514cf
Chain: Ulalo Subnet
Block: 11269
Status: Success (cross-chain message sent)
```

**Message Details:**
```
Message ID: 0x1e99d3480a7d34812ea1d9ade33fa6ef70c7a748c8c6fd8465241c86a69cb54a
Source: NativeTokenRemote (Subnet)
Target: ERC20TokenHome (Fuji)
Type: REGISTER_REMOTE
```

### Complete Token Transfer Flow

**1. Pre-Transfer Setup**
```bash
# Approve tokens
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $ERC20_TOKEN "approve(address,uint256)" $ERC20_TOKEN_HOME $AMOUNT

# Wait for registration completion
./scripts/monitor_relayer.sh

# Add collateral
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $ERC20_TOKEN_HOME "addCollateral(bytes32,address,uint256)" \
  $SUBNET_BLOCKCHAIN_ID $NATIVE_TOKEN_REMOTE $COLLATERAL_AMOUNT
```

**2. Execute Transfer**
```bash
# Send ERC20 → Native AVAX
cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
  $ERC20_TOKEN_HOME "send((bytes32,address,uint256,uint256,address,address),uint256)" \
  "($SUBNET_BLOCKCHAIN_ID,$RECIPIENT,$AMOUNT,0,0x0000000000000000000000000000000000000000,0x0000000000000000000000000000000000000000)" \
  $AMOUNT
```

**3. Monitor Transfer**
```bash
# Check balances before
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN "balanceOf(address)" $WALLET
cast call --rpc-url $SUBNET_RPC_URL $NATIVE_TOKEN_REMOTE "balanceOf(address)" $WALLET

# Wait for relayer processing (1-5 minutes)

# Check balances after
cast call --rpc-url $FUJI_RPC_URL $ERC20_TOKEN "balanceOf(address)" $WALLET
cast call --rpc-url $SUBNET_RPC_URL $NATIVE_TOKEN_REMOTE "balanceOf(address)" $WALLET
```

### Resources and Links

**Documentation:**
- [Avalanche ICM Documentation](https://docs.avax.network/cross-chain)
- [ICTT Academy Guide](https://build.avax.network/academy/interchain-token-transfer)
- [Teleporter Documentation](https://docs.avax.network/subnets/teleporter)

**Repositories:**
- [ICM Contracts](https://github.com/ava-labs/icm-contracts)
- [ICM Relayer](https://github.com/ava-labs/icm)

**Explorers:**
- [Fuji C-Chain](https://testnet.snowtrace.io)
- [Subnet Explorer](https://subnets.avax.network)

**Support:**
- [Avalanche Discord](https://chat.avax.network/)
- [GitHub Issues](https://github.com/ava-labs/icm-contracts/issues)

---

## Conclusion

This guide provided a complete walkthrough of deploying ICTT infrastructure, from initial setup through testing and relayer configuration. The key points:

1. **Proper Deployment Order**: Registry → Messenger → TokenHome → TokenRemote
2. **Initialization Requirements**: Blockchain IDs must be set before messaging
3. **Registration Process**: Cross-chain message from Remote to Home
4. **Relayer Necessity**: Required for all cross-chain communication
5. **Monitoring Tools**: Essential for tracking message delivery

The deployed system successfully demonstrates cross-chain token transfers between Fuji C-Chain and Ulalo Subnet, with comprehensive monitoring and debugging capabilities. 