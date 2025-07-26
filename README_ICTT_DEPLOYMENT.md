# Avalanche Interchain Token Transfer (ICTT) Deployment Guide

This guide will help you deploy and test Avalanche Interchain Token Transfer (ICTT) contracts on **Fuji C-Chain** and a **Subnet testnet**.

## 📋 Prerequisites

- [Foundry](https://book.getfoundry.sh/) installed and configured
- [Go](https://golang.org/) installed (for relayer)
- Test AVAX tokens on Fuji C-Chain
- Access to a Subnet testnet
- A funded wallet for deployment

## 🚀 Quick Start

### 1. **Setup Environment**

```bash
# Copy the example environment file
cp env.example .env

# Edit the .env file with your configuration
nano .env
```

### 2. **Configure Your .env File**

Update the following variables in your `.env` file:

```bash
# Network Configuration
FUJI_RPC_URL=https://api.avax-test.network/ext/bc/C/rpc
FUJI_CHAIN_ID=43113
FUJI_BLOCKCHAIN_ID=0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5

# Your Subnet Configuration (Ulalo Subnet)
SUBNET_RPC_URL=https://rpc.ulalo.xyz/34CjKI4QNj4VJKuT12/ext/bc/WxJtVSojQ1LpPguqJCq45NZutD8T8aZpnnAZTZyfPkNKrsjye/rpc
SUBNET_CHAIN_ID=237776
SUBNET_BLOCKCHAIN_ID=0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3

# Deployer Configuration
DEPLOYER_PRIVATE_KEY=0xYOUR_PRIVATE_KEY_HERE
DEPLOYER_ADDRESS=0xYOUR_WALLET_ADDRESS_HERE

# Token Configuration
TOKEN_NAME="Test Token"
TOKEN_SYMBOL="TEST"
TOKEN_DECIMALS=18
TOKEN_INITIAL_SUPPLY=1000000000000000000000000
```

### 3. **Deploy Contracts**

```bash
# Deploy all ICTT contracts
./scripts/deploy_ictt.sh
```

This will deploy:
- ✅ TeleporterRegistry (both chains)
- ✅ TeleporterMessenger (both chains)
- ✅ ERC20TokenHome (Fuji C-Chain)
- ✅ NativeTokenRemote (Subnet)

### 4. **Register Contracts**

```bash
# Register remote contracts with home contracts
./scripts/register_contracts.sh
```

### 5. **Test Cross-Chain Transfers**

```bash
# Test the ICTT functionality
./scripts/test_ictt.sh
```

## 📁 Contract Deployment Order

The deployment follows this specific order:

| Step | Contract | Chain | Purpose |
|------|----------|-------|---------|
| 1 | TeleporterRegistry | Both | Registry for Teleporter versions |
| 2 | TeleporterMessenger | Both | Cross-chain messaging infrastructure |
| 3 | ERC20TokenHome | Fuji C-Chain | Home contract for ERC-20 token bridging |
| 4 | NativeTokenRemote | Subnet | Remote contract for native AVAX bridging |
| 5 | Registration | Both | Link contracts for cross-chain communication |

## 🔧 Contract Details

### **TeleporterRegistry**
- **Purpose**: Manages different versions of TeleporterMessenger contracts
- **Deployment**: Deployed on both Fuji C-Chain and Subnet
- **Constructor**: Takes initial protocol entries

### **TeleporterMessenger**
- **Purpose**: Handles cross-chain message sending and receiving
- **Deployment**: Deployed on both Fuji C-Chain and Subnet
- **Features**: Message queuing, receipt handling, fee management

### **ERC20TokenHome**
- **Purpose**: Manages ERC-20 token bridging from Fuji C-Chain to remote chains
- **Deployment**: Deployed on Fuji C-Chain
- **Constructor**: Requires TeleporterRegistry, token address, and decimals

### **NativeTokenRemote**
- **Purpose**: Mints/burns AVAX tokens on remote chain based on home chain activity
- **Deployment**: Deployed on Subnet
- **Constructor**: Requires TokenRemoteSettings struct with home chain details and native asset symbol

## 🌐 Cross-Chain Communication

### **How ICTT Works**

1. **ERC-20 Token Lock**: User calls `send()` on ERC20TokenHome with ERC-20 tokens
2. **Message Creation**: TeleporterMessenger creates cross-chain message
3. **Relayer Processing**: Relayer picks up message and delivers to destination
4. **Native AVAX Mint**: NativeTokenRemote mints AVAX tokens on destination chain
5. **Receipt**: Receipt sent back to confirm successful transfer

### **Relayer Setup**

You need a relayer running for cross-chain communication:

```bash
# Example relayer configuration
# (This depends on your specific relayer implementation)
```

## 🧪 Testing

### **Manual Testing**

1. **Check Balances**:
   ```bash
   cast call --rpc-url $FUJI_RPC_URL $TOKEN_ADDRESS "balanceOf(address)" $WALLET_ADDRESS
   ```

2. **Send ERC-20 Tokens Cross-Chain**:
   ```bash
   cast send --rpc-url $FUJI_RPC_URL --private-key $PRIVATE_KEY \
     $TOKEN_HOME_ADDRESS \
     "send(bytes32,address,uint256,uint256,address,address)" \
     $DESTINATION_BLOCKCHAIN_ID \
     $DESTINATION_ADDRESS \
     $AMOUNT \
     0 \
     0x0000000000000000000000000000000000000000 \
     0x0000000000000000000000000000000000000000
   ```

### **Automated Testing**

The `test_ictt.sh` script performs:
- ✅ Initial ERC-20 token balance checks
- ✅ Cross-chain ERC-20 to AVAX transfer (Fuji → Subnet)
- ✅ Cross-chain AVAX to ERC-20 transfer (Subnet → Fuji)
- ✅ Final balance verification

## 📊 Monitoring

### **Contract Addresses**

After deployment, contract addresses are saved in:
```
deployed_addresses/
├── fuji_TeleporterRegistry.txt
├── fuji_TeleporterMessenger.txt
├── fuji_ERC20TokenHome.txt
├── fuji_ExampleERC20Decimals.txt
├── subnet_TeleporterRegistry.txt
├── subnet_TeleporterMessenger.txt
└── subnet_NativeTokenRemote.txt
```

### **Transaction Monitoring**

- **Fuji C-Chain**: [Snowtrace Testnet](https://testnet.snowtrace.io)
- **Subnet**: Your subnet's block explorer

## 🔍 Troubleshooting

### **Common Issues**

1. **Deployment Fails**:
   - Check RPC URLs are accessible
   - Verify private key has sufficient funds
   - Ensure gas limits are appropriate

2. **Cross-Chain Transfers Not Working**:
   - Verify relayer is running
   - Check contract registration completed
   - Monitor relayer logs for errors

3. **Contract Verification Fails**:
   - Ensure compiler version matches (0.8.25)
   - Check constructor arguments are correct

### **Debug Commands**

```bash
# Check contract deployment
cast code --rpc-url $FUJI_RPC_URL $CONTRACT_ADDRESS

# Check contract state
cast call --rpc-url $FUJI_RPC_URL $CONTRACT_ADDRESS "functionName()"

# Monitor events
cast logs --rpc-url $FUJI_RPC_URL --from-block latest $CONTRACT_ADDRESS
```

## 📚 Additional Resources

- [Avalanche ICTT Academy](https://build.avax.network/academy/interchain-token-transfer)
- [ICTT Documentation](https://docs.avax.network/subnets/interchain-token-transfer)
- [Teleporter Documentation](https://docs.avax.network/subnets/teleporter)
- [Foundry Book](https://book.getfoundry.sh/)

## 🤝 Support

If you encounter issues:

1. Check the troubleshooting section above
2. Review the [Avalanche Discord](https://chat.avax.network/)
3. Check [GitHub Issues](https://github.com/ava-labs/icm-contracts/issues)

## 📄 License

This project is licensed under the same terms as the [ICM Contracts repository](https://github.com/ava-labs/icm-contracts). 




=== Successfully Deployed Contracts ===
Fuji TeleporterRegistry: 0xad0513cDb4385f04da3357D6287A60DdEDd2C766
Fuji TeleporterMessenger: 0x5899401fAaF1de41cAc5e482e69ad9a6118bDd97
Subnet TeleporterRegistry: 0xdAc1941403B174018A543Dd4a626a3D42d192b58
Subnet TeleporterMessenger: 0x151dAc3FFe47AE025DCf0Aa52674411Bb13DC3Ab

pleERC20Decimals --rpc-url $FUJI_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY --broadcast --constructor-args 
18                            source .env && forge create contracts/ictt/mocks/ExampleERC20Decimals.sol:Exam
pleERC20Decimals --rpc-url $FUJI_RPC_URL --private-key $DEPLOYER_PRIVATE_KEY --broadcast --constructor-args 
18
icm-contracts git:(main) ✗ echo "0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781" > deployed_addresses/fuji_Ex
ampleERC20Decimals.txt        echo "0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781" > deployed_addresses/fuji_Ex
ampleERC20Decimals.txt

Deployer: 0x5548b799EFA78555bb64c6D2497d59bE8cc63eaB
Deployed to: 0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781
Transaction hash: 0x29299678f5040239a0ca13e7828af3d22d965e9830e5a9c1999e65f9bf66dc7e
➜  icm-contracts git:(main) ✗


Deployer: 0x5548b799EFA78555bb64c6D2497d59bE8cc63eaB
Deployed to: 0x621FE9991ca8DFD757767d9D336dB40c31cBb8e5
Transaction hash: 0x7cea9c664a97de205ea2693864b2b5650f45c1c443e4777de05f79e06e4b8992
➜  icm-contracts git:(main) ✗

No files changed, compilation skipped
Deployer: 0x5548b799EFA78555bb64c6D2497d59bE8cc63eaB
Deployed to: 0x0d31E3B13d3696BEfd20b2036199679f8a62EB70
Transaction hash: 0xeedddeea291bf1be3a4c9d45b88d2c97c7a59fc6649ea1832e27f27b68f340f4
➜  icm-contracts git:(main) ✗

icm-contracts git:(main) ✗ echo "0xa76966E6BF483EbAe1ce7838E642e6D95748C2C2" > deployed_addresses/subnet_
NativeTokenRemote.txt         echo "0xa76966E6BF483EbAe1ce7838E642e6D95748C2C2" > deployed_addresses/subnet_
NativeTokenRemote.txt


📋 DEPLOYED CONTRACT ADDRESSES:
=================================

🔵 Fuji C-Chain (Testnet):
  TeleporterRegistry:   0x621FE9991ca8DFD757767d9D336dB40c31cBb8e5
  TeleporterMessenger:  0x5899401fAaF1de41cAc5e482e69ad9a6118bDd97
  ERC20 Token:          0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781
  ERC20TokenHome:       0x0d31E3B13d3696BEfd20b2036199679f8a62EB70

🟣 Ulalo Subnet:
  TeleporterRegistry:   0xC6Aa0c8b146c81aBE51a04311E2D5817CAaaAf80
  TeleporterMessenger:  0x151dAc3FFe47AE025DCf0Aa52674411Bb13DC3Ab
  NativeTokenRemote:    0xa76966E6BF483EbAe1ce7838E642e6D95748C2C2

🔗 Network Information:
  Fuji Blockchain ID:   0x7fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d5
  Subnet Blockchain ID: 0x4403677cb13e06062370ea0992d190659ee43a4638347766cea8c06b651501c3
  Deployer Address:     0x5548b799EFA78555bb64c6D2497d59bE8cc63eaB


📋 What Was Deployed:
🔵 Fuji C-Chain (Testnet):
✅ TeleporterRegistry: 0x621FE9991ca8DFD757767d9D336dB40c31cBb8e5
✅ TeleporterMessenger: 0x5899401fAaF1de41cAc5e482e69ad9a6118bDd97
✅ ERC20 Token (Mock Token): 0x833C26d63Aa6B7A8550F7F3D8a8a840800dFC781
✅ ERC20TokenHome: 0x0d31E3B13d3696BEfd20b2036199679f8a62EB70
🟣 Ulalo Subnet:
✅ TeleporterRegistry: 0xC6Aa0c8b146c81aBE51a04311E2D5817CAaaAf80
✅ TeleporterMessenger: 0x151dAc3FFe47AE025DCf0Aa52674411Bb13DC3Ab
✅ NativeTokenRemote: 0xa76966E6BF483EbAe1ce7838E642e6D95748C2C2

Message Details:
Transaction Hash: 0xac5130c83a7534afa29bca133c168be51197683072157254801687308f4514cf
Message ID: 0x1e99d3480a7d34812ea1d9ade33fa6ef70c7a748c8c6fd8465241c86a69cb54a
Source: NativeTokenRemote (Subnet)
Target: ERC20TokenHome (Fuji C-Chain)