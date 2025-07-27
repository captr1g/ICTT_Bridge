# Manual One-by-One Chain Registration

This document explains the **manual one-by-one chain registration** approach that has been added to the ICTT deployment process. This approach ensures reliable cross-chain setup by manually registering each chain with the other.

## 🎯 Overview

Instead of relying solely on automatic relayer processing, this approach:

1. **Manually sends registration** from NativeTokenRemote (Subnet) to ERC20TokenHome (Fuji)
2. **Monitors the cross-chain message** processing in real-time
3. **Automatically adds collateral** when registration completes
4. **Verifies the complete setup** with comprehensive checks

## 🚀 Usage

### Option 1: Integrated with Deployment

The manual registration is now **automatically included** in the main deployment script:

```bash
npm run deploy
```

This will:
- Deploy all contracts
- Automatically perform manual registration
- Monitor and verify the process

### Option 2: Standalone Registration

If you need to register chains separately (e.g., after deployment or to retry):

```bash
npm run register-chains
```

### Option 3: Manual Shell Script

Use the proven shell script approach:

```bash
./scripts/test_from_scratch.sh --continue-from registration
```

## 📋 What the Manual Registration Does

### Step 1: Cross-Chain Registration
- Sends `registerWithHome()` transaction from NativeTokenRemote (Subnet)
- Creates ICM/Teleporter message to ERC20TokenHome (Fuji)
- Saves transaction details for monitoring

### Step 2: Real-Time Monitoring
- Monitors registration status every 10 seconds
- Waits up to 5 minutes for cross-chain processing
- Provides real-time feedback with status dots

### Step 3: Automatic Collateral Addition
- Checks if registration completed successfully
- Automatically adds 2 ETH collateral to ERC20TokenHome
- Skips if registration is still pending

### Step 4: Comprehensive Verification
- ✅ Registration Status
- ✅ Fuji Contract Code Verification  
- ✅ Subnet Contract Code Verification

## 🔍 Expected Output

```
🔗 Manual One-by-One Chain Registration

=======================================
This script will:
1. Register NativeTokenRemote (Subnet) with ERC20TokenHome (Fuji)
2. Monitor cross-chain message processing (up to 5 minutes)
3. Add collateral when registration completes
4. Verify complete setup

🔄 Step 1: Cross-Chain Registration
✅ Registration transaction confirmed: 0x953709...
📤 Cross-chain message sent from Subnet to Fuji
📋 Block Number: 12361

🔄 Step 2: Monitoring Registration
⏳ Monitoring Registration Status...
Cross-chain messages typically take 1-5 minutes to process
....................
✅ Registration confirmed on Fuji!
🎉 Cross-chain registration successful!

🔄 Step 3: Adding Collateral
💰 Checking Collateral Requirements...
✅ Collateral added successfully: 0xabc123...
💰 Added 2.0 ETH collateral

🔄 Step 4: Final Verification
🔍 Final Registration Verification...
✅ Registration Status
✅ Fuji Contract Code
✅ Subnet Contract Code

🎉 Registration Process Complete!
=====================================
✅ All steps completed successfully!
📋 The ICTT system is ready for cross-chain transfers
```

## ⚠️ Handling Timeouts

If registration times out (normal for cross-chain operations):

```
⚠️  Registration timeout reached (5 minutes)
💡 This is normal for cross-chain operations
📋 The registration message was sent successfully
🔄 You can check status later or wait for relayer processing

⏳ Some steps are still pending:
  • Registration still processing
  • Collateral not yet added
  • Some verifications pending

💡 This is normal for cross-chain operations
🔄 Re-run this script in a few minutes to check status
```

**What to do:**
1. **Wait 5-10 more minutes** for ICM relayer processing
2. **Re-run the script**: `npm run register-chains`
3. **Check relayer status** and ensure it's running

## 🛠 Troubleshooting

### Registration Transaction Fails
```bash
# Check contract deployments
cast code <ERC20TokenHome_ADDRESS> --rpc-url $FUJI_RPC_URL
cast code <NativeTokenRemote_ADDRESS> --rpc-url $SUBNET_RPC_URL

# Check balances
cast balance $DEPLOYER_ADDRESS --rpc-url $FUJI_RPC_URL
cast balance $DEPLOYER_ADDRESS --rpc-url $SUBNET_RPC_URL
```

### Registration Never Completes
1. **Check ICM relayer** is running and configured correctly
2. **Verify blockchain IDs** match in configuration
3. **Check network connectivity** between chains
4. **Monitor relayer logs** for processing messages

### Collateral Addition Fails
```bash
# Manually add collateral
cast send <ERC20TokenHome> "addCollateral(bytes32,address)" \
  $SUBNET_BLOCKCHAIN_ID <NativeTokenRemote> \
  --value 2ether --rpc-url $FUJI_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY
```

## 📁 Generated Files

The registration process creates:

- `deployed_addresses/registration_status.json` - Registration transaction details
- Console logs with all transaction hashes and status

## 🎯 Benefits

### ✅ Reliability
- **Manual control** over registration timing
- **Real-time monitoring** instead of blind waiting
- **Automatic retry** capability

### ✅ Transparency  
- **Clear status feedback** at each step
- **Transaction hashes** for all operations
- **Detailed error messages** for troubleshooting

### ✅ Flexibility
- **Can be run standalone** or integrated
- **Handles timeouts gracefully** 
- **Provides manual alternatives** when needed

### ✅ Production Ready
- **Comprehensive error handling**
- **Status persistence** for monitoring
- **Detailed logging** for debugging

## 🔗 Integration with Existing Workflows

This approach is **fully compatible** with existing scripts:

- `scripts/deploy.js` - Now includes automatic registration
- `scripts/test_from_scratch.sh` - Can use `--continue-from registration`
- `scripts/monitor_test_progress.sh` - Monitors registration status
- Docker and native relayer setups work unchanged

The manual registration approach ensures that your ICTT system is **reliable, transparent, and production-ready** for cross-chain token transfers! 