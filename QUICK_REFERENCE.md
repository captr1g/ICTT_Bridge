# ICTT Quick Reference Guide

## 🚀 Quick Commands

### Environment Setup
```bash
# Load environment
source .env

# Check balances
cast call --rpc-url $FUJI_RPC_URL $(cat deployed_addresses/fuji_ExampleERC20Decimals.txt) "balanceOf(address)" $DEPLOYER_ADDRESS
cast call --rpc-url $SUBNET_RPC_URL $(cat deployed_addresses/subnet_NativeTokenRemote.txt) "balanceOf(address)" $DEPLOYER_ADDRESS
```

### Monitor Registration Status
```bash
# Quick status check
./scripts/monitor_relayer.sh

# Check if registration completed
cast call --rpc-url $FUJI_RPC_URL $(cat deployed_addresses/fuji_ERC20TokenHome.txt) "getCollateralNeeded(bytes32,address)" $SUBNET_BLOCKCHAIN_ID $(cat deployed_addresses/subnet_NativeTokenRemote.txt)
```

### Verify All Registrations
```bash
# 1. TeleporterMessenger in Registry
cast call --rpc-url $FUJI_RPC_URL $(cat deployed_addresses/fuji_TeleporterRegistry.txt) "getAddressFromVersion(uint256)" 1
cast call --rpc-url $SUBNET_RPC_URL $(cat deployed_addresses/subnet_TeleporterRegistry.txt) "getAddressFromVersion(uint256)" 1

# 2. Blockchain IDs initialized  
cast call --rpc-url $FUJI_RPC_URL $(cat deployed_addresses/fuji_TeleporterMessenger.txt) "blockchainID()"
cast call --rpc-url $SUBNET_RPC_URL $(cat deployed_addresses/subnet_TeleporterMessenger.txt) "blockchainID()"

# 3. ICTT contracts registered (should return collateral amount, not error)
cast call --rpc-url $FUJI_RPC_URL $(cat deployed_addresses/fuji_ERC20TokenHome.txt) "getCollateralNeeded(bytes32,address)" $SUBNET_BLOCKCHAIN_ID $(cat deployed_addresses/subnet_NativeTokenRemote.txt)
```

### Cross-Chain Transfer (After Registration)
```bash
# 1. Add collateral (10 EXMP)
cast send --rpc-url $FUJI_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY \
  $(cat deployed_addresses/fuji_ERC20TokenHome.txt) \
  "addCollateral(bytes32,address,uint256)" \
  $SUBNET_BLOCKCHAIN_ID \
  $(cat deployed_addresses/subnet_NativeTokenRemote.txt) \
  10000000000000000000

# 2. Execute transfer (1 EXMP → 1 AVAX)
cast send --rpc-url $FUJI_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY \
  $(cat deployed_addresses/fuji_ERC20TokenHome.txt) \
  "send((bytes32,address,uint256,uint256,address,address),uint256)" \
  "($SUBNET_BLOCKCHAIN_ID,$DEPLOYER_ADDRESS,1000000000000000000,0,0x0000000000000000000000000000000000000000,0x0000000000000000000000000000000000000000)" \
  1000000000000000000
```

## 📋 Contract Addresses

**Fuji C-Chain:**
- TeleporterRegistry: `0x621FE9991ca8DFD757767d9D336dB40c31cBb8e5`
- TeleporterMessenger: `0x5899401fAaF1de41cAc5e482e69ad9a6118bDd97`
- ERC20 Token: `0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781`
- ERC20TokenHome: `0x0d31E3B13d3696BEfd20b2036199679f8a62EB70`

**Ulalo Subnet:**
- TeleporterRegistry: `0xC6Aa0c8b146c81aBE51a04311E2D5817CAaaAf80`
- TeleporterMessenger: `0x151dAc3FFe47AE025DCf0Aa52674411Bb13DC3Ab`
- NativeTokenRemote: `0xa76966E6BF483EbAe1ce7838E642e6D95748C2C2`

## 🔗 Network Info

**Blockchain IDs:**
- Fuji: `0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5`
- Subnet: `0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3`

**Key Transaction:**
- Registration TX: `0xac5130c83a7534afa29bca133c168be51197683072157254801687308f4514cf`

## 🔍 Troubleshooting

**Registration Issues:**
```bash
# Check if relayer is processing messages
cast call --rpc-url $SUBNET_RPC_URL $(cat deployed_addresses/subnet_TeleporterMessenger.txt) "messageNonce()"
cast call --rpc-url $FUJI_RPC_URL $(cat deployed_addresses/fuji_TeleporterMessenger.txt) "messageNonce()"
```

**Transfer Issues:**
```bash
# Error: "TokenHome: remote not registered" → Wait for registration
# Error: "insufficient collateral" → Add more collateral
# Error: "insufficient allowance" → Approve more tokens
```

## 📱 Useful Links

- [Snowtrace (Fuji)](https://testnet.snowtrace.io)
- [ICM Documentation](https://docs.avax.network/cross-chain)
- [Avalanche Discord](https://chat.avax.network/) 