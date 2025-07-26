#!/usr/bin/env bash
# Copyright (C) 2024, Ava Labs, Inc. All rights reserved.
# See the file LICENSE for licensing terms.

set -e

# =============================================================================
# ICM RELAYER MONITORING SCRIPT
# =============================================================================
# This script monitors cross-chain message delivery and relayer status
# =============================================================================

# Load environment variables
if [ -f .env ]; then
    echo "Loading environment variables from .env file..."
    set -a
    source .env
    set +a
else
    echo "Error: .env file not found. Please create one based on env.example"
    exit 1
fi

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to check registration status
check_registration_status() {
    print_status "Checking registration status..."
    
    # Try to get collateral needed - this will work if registration is complete
    local result=$(cast call --rpc-url "$FUJI_RPC_URL" "$(cat deployed_addresses/fuji_ERC20TokenHome.txt)" \
        "getCollateralNeeded(bytes32,address)" \
        "$SUBNET_BLOCKCHAIN_ID" \
        "$(cat deployed_addresses/subnet_NativeTokenRemote.txt)" 2>/dev/null || echo "FAILED")
    
    if [ "$result" != "FAILED" ]; then
        print_success "✅ Registration completed! Collateral needed: $result"
        return 0
    else
        print_warning "⏳ Registration still pending..."
        return 1
    fi
}

# Function to monitor recent blocks for events
monitor_fuji_events() {
    print_status "Monitoring Fuji C-Chain for cross-chain message delivery..."
    
    local current_block=$(cast block-number --rpc-url "$FUJI_RPC_URL")
    local search_from=$((current_block - 50))
    
    echo "  Current block: $current_block"
    echo "  Searching from block: $search_from"
    
    # Check for ReceiveCrossChainMessage events
    local events=$(cast logs --rpc-url "$FUJI_RPC_URL" \
        --from-block "$search_from" \
        --to-block latest \
        --address "$(cat deployed_addresses/fuji_TeleporterMessenger.txt)" \
        2>/dev/null | wc -l)
    
    if [ "$events" -gt 0 ]; then
        print_success "Found $events TeleporterMessenger events in recent blocks"
    else
        print_warning "No recent TeleporterMessenger events found"
    fi
}

# Function to check message nonce
check_message_nonce() {
    print_status "Checking TeleporterMessenger message nonces..."
    
    # Check sent messages from subnet
    local subnet_nonce=$(cast call --rpc-url "$SUBNET_RPC_URL" \
        "$(cat deployed_addresses/subnet_TeleporterMessenger.txt)" \
        "messageNonce()" 2>/dev/null || echo "0")
    
    # Check received messages on fuji
    local fuji_nonce=$(cast call --rpc-url "$FUJI_RPC_URL" \
        "$(cat deployed_addresses/fuji_TeleporterMessenger.txt)" \
        "messageNonce()" 2>/dev/null || echo "0")
    
    echo "  Subnet messages sent: $(cast --to-dec $subnet_nonce)"
    echo "  Fuji messages sent: $(cast --to-dec $fuji_nonce)"
}

# Function to display relayer information
display_relayer_info() {
    echo ""
    echo "🔍 ICM RELAYER MONITORING DASHBOARD"
    echo "=================================="
    echo ""
    echo "📋 Cross-Chain Message Details:"
    echo "  Registration TX: 0xac5130c83a7534afa29bca133c168be51197683072157254801687308f4514cf"
    echo "  Source: NativeTokenRemote (Subnet)"
    echo "  Target: ERC20TokenHome (Fuji)"
    echo "  Message ID: 0x1e99d3480a7d34812ea1d9ade33fa6ef70c7a748c8c6fd8465241c86a69cb54a"
    echo ""
    echo "🌐 Network Information:"
    echo "  Fuji Blockchain ID: $FUJI_BLOCKCHAIN_ID"
    echo "  Subnet Blockchain ID: $SUBNET_BLOCKCHAIN_ID"
    echo ""
    echo "📡 Contract Addresses:"
    echo "  Fuji TeleporterMessenger: $(cat deployed_addresses/fuji_TeleporterMessenger.txt)"
    echo "  Subnet TeleporterMessenger: $(cat deployed_addresses/subnet_TeleporterMessenger.txt)"
    echo "  ERC20TokenHome: $(cat deployed_addresses/fuji_ERC20TokenHome.txt)"
    echo "  NativeTokenRemote: $(cat deployed_addresses/subnet_NativeTokenRemote.txt)"
    echo ""
}

# Function to provide next steps
show_next_steps() {
    echo ""
    echo "🚀 NEXT STEPS AFTER REGISTRATION:"
    echo "================================"
    echo ""
    echo "1. 💰 Add Collateral:"
    echo "   cast send --rpc-url \$FUJI_RPC_URL --private-key \$DEPLOYER_PRIVATE_KEY \\"
    echo "     \$(cat deployed_addresses/fuji_ERC20TokenHome.txt) \\"
    echo "     \"addCollateral(bytes32,address,uint256)\" \\"
    echo "     \$SUBNET_BLOCKCHAIN_ID \\"
    echo "     \$(cat deployed_addresses/subnet_NativeTokenRemote.txt) \\"
    echo "     10000000000000000000"
    echo ""
    echo "2. 🔄 Execute Cross-Chain Transfer:"
    echo "   cast send --rpc-url \$FUJI_RPC_URL --private-key \$DEPLOYER_PRIVATE_KEY \\"
    echo "     \$(cat deployed_addresses/fuji_ERC20TokenHome.txt) \\"
    echo "     \"send((bytes32,address,uint256,uint256,address,address),uint256)\" \\"
    echo "     \"(\$SUBNET_BLOCKCHAIN_ID,\$DEPLOYER_ADDRESS,1000000000000000000,0,0x0000000000000000000000000000000000000000,0x0000000000000000000000000000000000000000)\" \\"
    echo "     1000000000000000000"
    echo ""
    echo "3. 📊 Monitor Balances:"
    echo "   # Fuji ERC20 Balance"
    echo "   cast call --rpc-url \$FUJI_RPC_URL \$(cat deployed_addresses/fuji_ExampleERC20Decimals.txt) \"balanceOf(address)\" \$DEPLOYER_ADDRESS"
    echo "   # Subnet AVAX Balance"
    echo "   cast call --rpc-url \$SUBNET_RPC_URL \$(cat deployed_addresses/subnet_NativeTokenRemote.txt) \"balanceOf(address)\" \$DEPLOYER_ADDRESS"
    echo ""
}

# Main monitoring function
main() {
    display_relayer_info
    
    echo "⏳ MONITORING STATUS:"
    echo "==================="
    echo ""
    
    # Check registration status
    if check_registration_status; then
        print_success "🎉 Registration is complete! Ready for cross-chain transfers."
        show_next_steps
        return 0
    fi
    
    # Monitor events
    monitor_fuji_events
    
    # Check message nonces
    check_message_nonce
    
    echo ""
    echo "⚙️  RELAYER STATUS:"
    echo "=================="
    print_warning "Registration message sent but not yet processed by ICM relayer"
    print_status "Expected processing time: 1-5 minutes"
    print_status "Run this script again in a few minutes to check status"
    echo ""
    echo "💡 Tips:"
    echo "  - Ensure ICM relayer is running and properly configured"
    echo "  - Check relayer logs for any error messages"
    echo "  - Verify network connectivity between chains"
    echo "  - Monitor the transaction on Snowtrace: https://testnet.snowtrace.io"
    echo ""
}

# Run main function
main "$@" 