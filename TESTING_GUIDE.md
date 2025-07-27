# ICTT Testing Guide - From Scratch

This guide will help you test the Interchain Token Transfer (ICTT) system from the beginning, with the ability to reset and start over if anything goes wrong.

## 🚀 Quick Start

### 1. **Prerequisites**
- Foundry installed (`forge`, `cast`)
- Docker (for relayer)
- Test tokens on Fuji and Subnet
- Environment variables configured in `.env`

### 2. **Run Complete Test**
```bash
# Test everything from scratch
./scripts/test_from_scratch.sh
```

### 3. **Monitor Progress**
```bash
# Check current status
./scripts/monitor_test_progress.sh
```

### 4. **Reset if Needed**
```bash
# Reset everything and start fresh
./scripts/test_from_scratch.sh --reset
```

## 📋 Testing Process Overview

The testing script performs these steps in order:

### **Phase 1: Environment Validation**
- ✅ Check environment variables
- ✅ Verify network connectivity
- ✅ Validate account balances

### **Phase 2: Contract Deployment**
- ✅ Deploy TeleporterRegistry (both chains)
- ✅ Deploy TeleporterMessenger (both chains)
- ✅ Deploy ERC20 token (Fuji)
- ✅ Deploy ERC20TokenHome (Fuji)
- ✅ Deploy NativeTokenRemote (Subnet)

### **Phase 3: Contract Registration**
- ✅ Register NativeTokenRemote with ERC20TokenHome
- ✅ Wait for cross-chain message processing
- ✅ Verify registration completion

### **Phase 4: Collateral Addition**
- ✅ Approve ERC20 tokens for TokenHome
- ✅ Add collateral to enable transfers
- ✅ Verify collateralization status

### **Phase 5: Cross-Chain Transfer**
- ✅ Execute Fuji → Subnet transfer
- ✅ Monitor transfer completion
- ✅ Verify balance changes

## 🔧 Troubleshooting

### **Common Issues & Solutions**

#### **1. Environment Variables Missing**
```bash
Error: Missing required environment variables
```
**Solution**: Check your `.env` file and ensure all required variables are set:
- `FUJI_RPC_URL`
- `SUBNET_RPC_URL`
- `DEPLOYER_PRIVATE_KEY`
- `FUJI_CHAIN_ID`
- `SUBNET_CHAIN_ID`
- `TOKEN_NAME`
- `TOKEN_SYMBOL`
- `TOKEN_DECIMALS`
- `FUJI_BLOCKCHAIN_ID`
- `SUBNET_BLOCKCHAIN_ID`

#### **2. Network Connectivity Issues**
```bash
Error: Cannot connect to Fuji/Subnet network
```
**Solution**: 
- Verify RPC URLs are correct
- Check network connectivity
- Ensure you have test tokens

#### **3. Low Account Balance**
```bash
Warning: Low Fuji/Subnet balance
```
**Solution**: 
- Get test tokens from faucets
- Fuji: https://faucet.avax.network/
- Subnet: Use your subnet's faucet

#### **4. Registration Not Complete**
```bash
Warning: Registration is not complete yet
```
**Solution**:
- Wait for ICM relayer to process the message
- Check relayer status: `./scripts/monitor_test_progress.sh`
- Registration typically takes 1-5 minutes

#### **5. Contract Deployment Failed**
```bash
Error: Failed to deploy contract
```
**Solution**:
- Check gas settings
- Verify contract compilation: `forge build`
- Ensure sufficient balance for deployment

### **Manual Verification Commands**

#### **Check Contract Deployment**
```bash
# List deployed contracts
ls deployed_addresses/

# Check specific contract
cat deployed_addresses/fuji_ERC20TokenHome.txt
```

#### **Check Registration Status**
```bash
# Get remote settings
cast call --rpc-url $FUJI_RPC_URL \
  $(cat deployed_addresses/fuji_ERC20TokenHome.txt) \
  "getRemoteTokenTransferrerSettings(bytes32,address)(bool,uint256,uint256,bool)" \
  $SUBNET_BLOCKCHAIN_ID \
  $(cat deployed_addresses/subnet_NativeTokenRemote.txt)
```

#### **Check Balances**
```bash
# Fuji ERC20 balance
cast call --rpc-url $FUJI_RPC_URL \
  $(cat deployed_addresses/fuji_ExampleERC20Decimals.txt) \
  "balanceOf(address)" \
  $(cast wallet address --private-key $DEPLOYER_PRIVATE_KEY)

# Subnet AVAX balance
cast call --rpc-url $SUBNET_RPC_URL \
  $(cat deployed_addresses/subnet_NativeTokenRemote.txt) \
  "balanceOf(address)" \
  $(cast wallet address --private-key $DEPLOYER_PRIVATE_KEY)
```

#### **Check Recent Events**
```bash
# Get recent events from TokenHome
cast logs --rpc-url $FUJI_RPC_URL \
  --from-block $(($(cast block-number --rpc-url $FUJI_RPC_URL) - 10)) \
  --address $(cat deployed_addresses/fuji_ERC20TokenHome.txt)
```

## 🔄 Reset and Start Over

If you need to start completely fresh:

```bash
# Reset everything
./scripts/test_from_scratch.sh --reset

# Or manually clean up
rm -rf deployed_addresses/
forge clean
```

## 📊 Monitoring Tools

### **Progress Monitor**
```bash
./scripts/monitor_test_progress.sh
```
This script checks:
- Contract deployment status
- Registration completion
- Collateral status
- Token balances
- Recent events
- Relayer status

### **Relayer Monitoring**
```bash
# Check relayer logs
tail -f relayer/awm-relayer.log

# Check relayer process
ps aux | grep awm-relayer
```

### **Contract Events**
```bash
# Monitor TokenHome events
cast logs --rpc-url $FUJI_RPC_URL \
  --follow \
  --address $(cat deployed_addresses/fuji_ERC20TokenHome.txt)
```

## 🎯 Expected Results

### **Successful Test Run**
1. ✅ All contracts deployed successfully
2. ✅ Registration completed within 5 minutes
3. ✅ Collateral added successfully
4. ✅ Cross-chain transfer completed
5. ✅ Balance changes verified

### **Test Output Example**
```
==================================================================
ICTT COMPREHENSIVE TESTING SCRIPT - FROM SCRATCH
==================================================================

[STEP] Checking environment variables...
[SUCCESS] All required environment variables are set

[STEP] Checking network connectivity...
[SUCCESS] Fuji network is accessible
[SUCCESS] Subnet network is accessible

[STEP] Checking deployer account balance...
[INFO] Deployer address: 0x...
[INFO] Fuji balance: 1.5 AVAX
[INFO] Subnet balance: 0.8 AVAX

[STEP] Building contracts...
[SUCCESS] Contracts built successfully

[STEP] Deploying all contracts...
[TEST] Deploying TeleporterRegistry on Fuji...
[SUCCESS] TeleporterRegistry deployed to: 0x...
...
[SUCCESS] All contracts deployed successfully!

[STEP] Testing contract registration...
[TEST] Registering NativeTokenRemote with ERC20TokenHome...
[SUCCESS] Registration completed successfully!

[STEP] Testing collateral addition...
[TEST] Approving ERC20 tokens for TokenHome...
[SUCCESS] Token approval transaction: 0x...
[TEST] Adding collateral to TokenHome...
[SUCCESS] Collateral added successfully! Remote is fully collateralized.

[STEP] Testing cross-chain transfer...
[TEST] Executing cross-chain transfer (Fuji → Subnet)...
[SUCCESS] Cross-chain transfer completed successfully!

[STEP] Test Results Summary
======================
...
[SUCCESS] ICTT system testing completed!
```

## 🚨 Emergency Procedures

### **If Testing Gets Stuck**
1. **Check relayer status**: `./scripts/monitor_test_progress.sh`
2. **Restart relayer**: `docker-compose -f relayer/docker-compose.yml restart`
3. **Reset and retry**: `./scripts/test_from_scratch.sh --reset`

### **If Contracts Are Corrupted**
1. **Reset everything**: `./scripts/test_from_scratch.sh --reset`
2. **Verify environment**: Check `.env` file
3. **Start fresh**: Run the test script again

### **If Network Issues Occur**
1. **Check RPC endpoints**: Verify URLs in `.env`
2. **Test connectivity**: `curl -X POST $FUJI_RPC_URL`
3. **Wait and retry**: Network issues are usually temporary

## 📞 Getting Help

If you encounter issues not covered in this guide:

1. **Check the logs**: Look at contract deployment and relayer logs
2. **Verify environment**: Ensure all variables are set correctly
3. **Test step by step**: Run individual commands manually
4. **Reset and retry**: Start fresh with the reset option

## 🎉 Success Criteria

Your ICTT system is working correctly when:

- ✅ All contracts deploy without errors
- ✅ Registration completes successfully
- ✅ Collateral can be added
- ✅ Cross-chain transfers work
- ✅ Balances update correctly
- ✅ No error messages in logs

Congratulations! You now have a fully functional Interchain Token Transfer system! 🚀 