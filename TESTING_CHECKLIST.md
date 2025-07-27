# ICTT Testing Checklist

## ✅ Pre-Testing Setup

### **Environment Setup**
- [ ] `.env` file created with all required variables
- [ ] Foundry installed (`forge`, `cast` commands work)
- [ ] Docker installed (for relayer)
- [ ] Test tokens available on Fuji testnet
- [ ] Test tokens available on your subnet

### **Required Environment Variables**
- [ ] `FUJI_RPC_URL` - Fuji testnet RPC endpoint
- [ ] `SUBNET_RPC_URL` - Your subnet RPC endpoint
- [ ] `DEPLOYER_PRIVATE_KEY` - Your private key (without 0x prefix)
- [ ] `FUJI_CHAIN_ID` - Fuji chain ID (usually 43113)
- [ ] `SUBNET_CHAIN_ID` - Your subnet chain ID
- [ ] `TOKEN_NAME` - ERC20 token name (e.g., "Test Token")
- [ ] `TOKEN_SYMBOL` - ERC20 token symbol (e.g., "TEST")
- [ ] `TOKEN_DECIMALS` - Token decimals (usually 18)
- [ ] `FUJI_BLOCKCHAIN_ID` - Fuji blockchain ID (32-byte hex)
- [ ] `SUBNET_BLOCKCHAIN_ID` - Your subnet blockchain ID (32-byte hex)
- [ ] `DEPLOYER_ADDRESS` - Your wallet address

### **Network Connectivity**
- [ ] Fuji testnet accessible
- [ ] Subnet accessible
- [ ] Sufficient balance on both networks (at least 0.1 AVAX each)

## 🚀 Testing Steps

### **Step 1: Initial Test**
```bash
# Run the complete test from scratch
./scripts/test_from_scratch.sh
```

### **Step 2: Monitor Progress**
```bash
# Check current status
./scripts/monitor_test_progress.sh
```

### **Step 3: Verify Results**
- [ ] All contracts deployed successfully
- [ ] Registration completed
- [ ] Collateral added successfully
- [ ] Cross-chain transfer worked
- [ ] Balances updated correctly

## 🔄 If Something Goes Wrong

### **Reset and Retry**
```bash
# Reset everything and start fresh
./scripts/test_from_scratch.sh --reset
```

### **Common Issues**
- [ ] Environment variables missing → Check `.env` file
- [ ] Network connectivity issues → Verify RPC URLs
- [ ] Low balance → Get test tokens from faucets
- [ ] Registration stuck → Wait for relayer (1-5 minutes)
- [ ] Contract deployment failed → Check gas settings

## 📊 Monitoring Commands

### **Check Status**
```bash
# Monitor overall progress
./scripts/monitor_test_progress.sh

# Check specific contract
cat deployed_addresses/fuji_ERC20TokenHome.txt

# Check balances
cast call --rpc-url $FUJI_RPC_URL \
  $(cat deployed_addresses/fuji_ExampleERC20Decimals.txt) \
  "balanceOf(address)" \
  $(cast wallet address --private-key $DEPLOYER_PRIVATE_KEY)
```

### **Check Events**
```bash
# Monitor recent events
cast logs --rpc-url $FUJI_RPC_URL \
  --from-block $(($(cast block-number --rpc-url $FUJI_RPC_URL) - 10)) \
  --address $(cat deployed_addresses/fuji_ERC20TokenHome.txt)
```

## 🎯 Success Indicators

### **All Tests Pass When:**
- [ ] ✅ No error messages in output
- [ ] ✅ All contracts have addresses in `deployed_addresses/`
- [ ] ✅ Registration status shows "complete"
- [ ] ✅ Collateral status shows "fully collateralized"
- [ ] ✅ Cross-chain transfer completes successfully
- [ ] ✅ Token balances change as expected

### **Expected Output**
```
[SUCCESS] All contracts deployed successfully!
[SUCCESS] Registration completed successfully!
[SUCCESS] Collateral added successfully! Remote is fully collateralized.
[SUCCESS] Cross-chain transfer completed successfully!
[SUCCESS] ICTT system testing completed!
```

## 🚨 Emergency Contacts

If you get stuck:
1. **Check the logs** - Look for error messages
2. **Verify environment** - Ensure all variables are set
3. **Reset and retry** - Use the reset option
4. **Check documentation** - Review `TESTING_GUIDE.md`

## 🎉 You're Ready!

Once all checkboxes are checked, your ICTT system is working correctly and ready for production use! 

graph TD
    A["Subnet: NativeTokenRemote"] -->|"1. registerWithHome()"| B["ICM Message Created"]
    B -->|"2. Warp Message"| C["ICM Relayer"]
    C -->|"3. Picks up message"| D["Processes & Validates"]
    D -->|"4. Delivers to Fuji"| E["Fuji: ERC20TokenHome"]
    E -->|"5. _receiveTeleporterMessage()"| F["Registration Complete"]
    
    G["Verification Data:"] -->|"Included in message"| H["- Subnet Blockchain ID<br/>- Contract Addresses<br/>- Initial Reserve Imbalance<br/>- Token Decimals"]
    
    style A fill:#e1f5fe
    style E fill:#f3e5f5
    style C fill:#fff3e0
    style F fill:#e8f5e8