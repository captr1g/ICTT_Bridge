# JavaScript Deployment Guide for ICTT

## Overview

This guide covers deploying and testing ICTT contracts using **JavaScript scripts** powered by **ethers.js**. The JavaScript approach provides better error handling, more readable code, and easier maintenance compared to bash scripts.

## 📋 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp env.example .env
# Edit .env with your settings

# 3. Build contracts
forge build

# 4. Deploy contracts
npm run deploy

# 5. Register contracts
npm run register

# 6. Test transfers
npm run test
```

## 🛠️ Prerequisites

### Required Software
- **Node.js** (v16+ recommended)
- **Foundry** (for contract compilation)
- **Git** (with submodules initialized)

### Setup Commands
```bash
# Install Node.js dependencies
npm install

# Install/update Foundry
curl -L https://foundry.paradigm.xyz | bash
foundryup

# Initialize Git submodules
git submodule update --init --recursive

# Build contracts
forge build
```

### Environment Configuration
Copy `env.example` to `.env` and configure:

```bash
# Network Configuration
FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc
FUJI_CHAIN_ID=43113
FUJI_BLOCKCHAIN_ID=0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5

SUBNET_RPC_URL=https://your-subnet-rpc-url
SUBNET_CHAIN_ID=237776
SUBNET_BLOCKCHAIN_ID=0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3

# Deployer Configuration
DEPLOYER_PRIVATE_KEY=0x...
DEPLOYER_ADDRESS=0x...

# Token Configuration
TOKEN_DECIMALS=18
MIN_TELEPORTER_VERSION=1
```

## 🚀 JavaScript Scripts

### 1. Deployment Script (`scripts/deploy.js`)

**Features:**
- ✅ Automatic contract compilation integration
- ✅ Proper deployment order enforcement
- ✅ Real-time gas estimation
- ✅ Automatic address saving
- ✅ Comprehensive error handling
- ✅ Progress indicators with spinners
- ✅ Deployment verification

**Usage:**
```bash
npm run deploy
```

**What it deploys:**
1. `TeleporterMessenger` (both chains)
2. `TeleporterRegistry` (both chains) 
3. `ExampleERC20Decimals` (Fuji C-Chain)
4. `ERC20TokenHome` (Fuji C-Chain)
5. `NativeTokenRemote` (Subnet)

**Advanced Options:**
```javascript
// Programmatic usage
const ICTTDeployer = require('./scripts/deploy.js');
const deployer = new ICTTDeployer();
await deployer.deploy();
```

### 2. Registration Script (`scripts/register.js`)

**Features:**
- ✅ Pre-registration validation
- ✅ Cross-chain message sending
- ✅ Automatic waiting with timeout
- ✅ Registration status verification
- ✅ Transaction history tracking

**Usage:**
```bash
npm run register
```

**What it does:**
1. Verifies TeleporterMessenger registrations
2. Validates blockchain ID initialization
3. Sends registration message from NativeTokenRemote to ERC20TokenHome
4. Monitors message delivery
5. Waits for registration completion (up to 5 minutes)

### 3. Testing Script (`scripts/test.js`)

**Features:**
- ✅ Flexible command-line options
- ✅ Balance monitoring
- ✅ Automatic token approvals
- ✅ Cross-chain transfer execution
- ✅ Transfer completion tracking
- ✅ Comprehensive test summary

**Usage:**
```bash
# Full test (collateral + transfer)
npm run test

# Only add collateral
npm run test -- --add-collateral

# Only execute transfer
npm run test -- --transfer

# Custom amounts
npm run test -- --amount 2.5 --collateral 15.0

# Transfer specific amount
npm run test -- --transfer --amount 0.1
```

### 4. Monitoring Script (`scripts/monitor.js`)

**Features:**
- ✅ Real-time status dashboard
- ✅ Registration monitoring
- ✅ Balance tracking
- ✅ Event monitoring
- ✅ Transaction history
- ✅ Continuous monitoring mode

**Usage:**
```bash
# Single monitoring check
npm run monitor

# Continuous monitoring (30s intervals)
npm run monitor -- --continuous

# Help
npm run monitor -- --help
```

## 📁 Generated Files

The scripts automatically create and manage several files:

### Address Files (`deployed_addresses/`)
- `fuji_TeleporterRegistry.txt`
- `fuji_TeleporterMessenger.txt`
- `fuji_ERC20TokenHome.txt`
- `fuji_ExampleERC20Decimals.txt`
- `subnet_TeleporterRegistry.txt`
- `subnet_TeleporterMessenger.txt`
- `subnet_NativeTokenRemote.txt`

### ABI Files (`abi/`)
- `TeleporterRegistry.json`
- `TeleporterMessenger.json`
- `ERC20TokenHome.json`
- `ExampleERC20Decimals.json`
- `NativeTokenRemote.json`

### Transaction History (`deployed_addresses/`)
- `deployment_summary.json` - Complete deployment info
- `registration_tx.json` - Registration transaction details
- `transfer_tx.json` - Latest transfer transaction

## 🔧 Advanced Usage

### Programmatic Integration

```javascript
// Deploy contracts
const ICTTDeployer = require('./scripts/deploy.js');
const deployer = new ICTTDeployer();
const result = await deployer.deploy();

// Register contracts
const ICTTRegistrar = require('./scripts/register.js');
const registrar = new ICTTRegistrar();
await registrar.register();

// Run tests
const ICTTTester = require('./scripts/test.js');
const tester = new ICTTTester();
await tester.test();

// Monitor status
const ICTTMonitor = require('./scripts/monitor.js');
const monitor = new ICTTMonitor();
await monitor.monitor();
```

### Custom Deployment Configuration

```javascript
const deployer = new ICTTDeployer();

// Override config
deployer.config.token.decimals = 6;
deployer.config.teleporter.minVersion = 2;

// Deploy with custom settings
await deployer.deploy();
```

### Error Handling

All scripts include comprehensive error handling:

```javascript
try {
    await deployer.deploy();
} catch (error) {
    console.error('Deployment failed:', error.message);
    // Handle specific error types
    if (error.message.includes('insufficient funds')) {
        console.log('Please add funds to deployer wallet');
    }
}
```

## 🔍 Troubleshooting

### Common Issues

**1. Contract Compilation Errors**
```bash
# Rebuild contracts
forge clean
forge build

# Check for missing dependencies
git submodule update --init --recursive
```

**2. Missing Environment Variables**
```bash
# Verify .env file exists and has required variables
cat .env | grep -E "(FUJI_RPC_URL|SUBNET_RPC_URL|DEPLOYER_PRIVATE_KEY)"
```

**3. Network Connectivity Issues**
```bash
# Test RPC connectivity
curl -X POST -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' \
  $FUJI_RPC_URL
```

**4. Insufficient Gas**
- Scripts automatically estimate gas with 20% buffer
- For complex transactions, manually increase gas limit in scripts

**5. Registration Timeout**
```bash
# Check relayer status
npm run monitor

# Manual registration verification
node -e "
const { ethers } = require('ethers');
const provider = new ethers.JsonRpcProvider(process.env.FUJI_RPC_URL);
const contract = new ethers.Contract('CONTRACT_ADDRESS', ['function getCollateralNeeded(bytes32,address) view returns (uint256)'], provider);
contract.getCollateralNeeded('BLOCKCHAIN_ID', 'REMOTE_ADDRESS').then(console.log).catch(console.error);
"
```

### Debug Mode

Enable verbose logging:
```bash
# Set debug environment variable
DEBUG=ictt:* npm run deploy
```

Add debug logging to scripts:
```javascript
const debug = require('debug')('ictt:deploy');
debug('Deploying contract:', contractName);
```

## 📊 Performance Comparison

| Feature | Bash Scripts | JavaScript Scripts |
|---------|-------------|-------------------|
| **Error Handling** | Basic | Comprehensive |
| **Progress Indicators** | Text only | Spinners + Colors |
| **Gas Estimation** | Manual | Automatic |
| **Transaction Verification** | Limited | Full verification |
| **File Management** | Manual | Automatic |
| **Code Reusability** | Low | High |
| **Debugging** | Difficult | Easy |
| **IDE Support** | Limited | Full IntelliSense |

## 🔗 Integration with Existing Tools

### Foundry Integration
```bash
# Use Foundry for testing
forge test

# Use JavaScript for deployment
npm run deploy
```

### Hardhat Integration
```javascript
// hardhat.config.js
module.exports = {
  networks: {
    fuji: {
      url: process.env.FUJI_RPC_URL,
      accounts: [process.env.DEPLOYER_PRIVATE_KEY]
    }
  }
};

// Deploy via Hardhat
npx hardhat run scripts/deploy.js --network fuji
```

### CI/CD Integration
```yaml
# .github/workflows/deploy.yml
name: Deploy ICTT
on: [push]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install
      - run: npm run deploy
        env:
          DEPLOYER_PRIVATE_KEY: ${{ secrets.DEPLOYER_PRIVATE_KEY }}
          FUJI_RPC_URL: ${{ secrets.FUJI_RPC_URL }}
```

## 🎯 Next Steps

1. **Deploy on Testnet**: Use the scripts to deploy on Fuji testnet
2. **Custom Token Bridge**: Modify for your specific token requirements
3. **Production Deployment**: Add multi-signature wallet support
4. **Monitoring Dashboard**: Build a web interface using the monitoring functions
5. **Automated Testing**: Integrate with your CI/CD pipeline

## 📚 Additional Resources

- **Contract Documentation**: `contracts/README.md`
- **Bash Scripts**: `scripts/deploy_ictt.sh` (legacy)
- **Complete Guide**: `ICTT_COMPLETE_GUIDE.md`
- **Quick Reference**: `QUICK_REFERENCE.md`
- **Foundry Documentation**: [book.getfoundry.sh](https://book.getfoundry.sh)
- **Ethers.js Documentation**: [docs.ethers.org](https://docs.ethers.org)

---

## 🎉 Benefits of JavaScript Approach

✅ **Better Developer Experience**
- Rich IDE support with IntelliSense
- Easy debugging and error handling
- Familiar JavaScript ecosystem

✅ **Enhanced Reliability**
- Automatic gas estimation
- Comprehensive error messages
- Transaction verification

✅ **Improved Maintainability**
- Modular, reusable code
- Easy to extend and customize
- Better testing capabilities

✅ **Rich Ecosystem**
- NPM package integration
- Extensive tooling support
- Community libraries

The JavaScript deployment scripts provide a modern, reliable, and developer-friendly approach to managing ICTT contract deployments! 