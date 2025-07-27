#!/usr/bin/env bash
# Copyright (C) 2024, Ava Labs, Inc. All rights reserved.
# See the file LICENSE for licensing terms.

set -e

# =============================================================================
# ICTT TEST PROGRESS MONITORING SCRIPT
# =============================================================================
# This script monitors the progress of ICTT testing and helps identify issues
# =============================================================================

# Load environment variables
if [ -f .env ]; then
    set -a
    source .env
    set +a
fi

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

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

print_step() {
    echo -e "${PURPLE}[STEP]${NC} $1"
}

# Function to check if contracts are deployed
check_contracts_deployed() {
    print_step "Checking contract deployment status..."
    
    if [ ! -d "deployed_addresses" ]; then
        print_error "No deployed_addresses directory found. Run the test script first."
        return 1
    fi
    
    local contracts=(
        "fuji_TeleporterRegistry.txt"
        "fuji_TeleporterMessenger.txt"
        "fuji_ERC20TokenHome.txt"
        "fuji_ExampleERC20Decimals.txt"
        "subnet_TeleporterRegistry.txt"
        "subnet_TeleporterMessenger.txt"
        "subnet_NativeTokenRemote.txt"
    )
    
    local missing_contracts=()
    for contract in "${contracts[@]}"; do
        if [ ! -f "deployed_addresses/$contract" ]; then
            missing_contracts+=("$contract")
        fi
    done
    
    if [ ${#missing_contracts[@]} -gt 0 ]; then
        print_warning "Missing deployed contracts:"
        for contract in "${missing_contracts[@]}"; do
            echo "  - $contract"
        done
        return 1
    fi
    
    print_success "All contracts are deployed"
    return 0
}

# Function to check registration status
check_registration_status() {
    print_step "Checking registration status..."
    
    if [ ! -f "deployed_addresses/fuji_ERC20TokenHome.txt" ] || [ ! -f "deployed_addresses/subnet_NativeTokenRemote.txt" ]; then
        print_error "Contract addresses not found. Deploy contracts first."
        return 1
    fi
    
    local fuji_token_home=$(cat deployed_addresses/fuji_ERC20TokenHome.txt)
    local subnet_token_remote=$(cat deployed_addresses/subnet_NativeTokenRemote.txt)
    
    # Try to call addCollateral to check if registration is complete
    if cast call \
        --rpc-url "$FUJI_RPC_URL" \
        "$fuji_token_home" \
        "addCollateral(bytes32,address,uint256)" \
        "$SUBNET_BLOCKCHAIN_ID" \
        "$subnet_token_remote" \
        "1000000000000000000" > /dev/null 2>&1; then
        
        print_success "Registration is complete! Ready for collateral addition."
        return 0
    else
        print_warning "Registration is not complete yet. Waiting for ICM relayer..."
        return 1
    fi
}

# Function to check collateral status
check_collateral_status() {
    print_step "Checking collateral status..."
    
    if [ ! -f "deployed_addresses/fuji_ERC20TokenHome.txt" ] || [ ! -f "deployed_addresses/subnet_NativeTokenRemote.txt" ]; then
        print_error "Contract addresses not found."
        return 1
    fi
    
    local fuji_token_home=$(cat deployed_addresses/fuji_ERC20TokenHome.txt)
    local subnet_token_remote=$(cat deployed_addresses/subnet_NativeTokenRemote.txt)
    
    # Get remote settings
    local settings=$(cast call \
        --rpc-url "$FUJI_RPC_URL" \
        "$fuji_token_home" \
        "getRemoteTokenTransferrerSettings(bytes32,address)(bool,uint256,uint256,bool)" \
        "$SUBNET_BLOCKCHAIN_ID" \
        "$subnet_token_remote")
    
    local registered=$(echo "$settings" | cut -d' ' -f1)
    local collateral_needed=$(echo "$settings" | cut -d' ' -f2)
    
    if [ "$registered" = "true" ]; then
        print_success "Remote is registered"
        
        if [ "$collateral_needed" = "0" ]; then
            print_success "Remote is fully collateralized! Ready for transfers."
            return 0
        else
            print_warning "Remote needs collateral: $collateral_needed wei"
            return 1
        fi
    else
        print_error "Remote is not registered"
        return 1
    fi
}

# Function to check balances
check_balances() {
    print_step "Checking token balances..."
    
    if [ ! -f "deployed_addresses/fuji_ExampleERC20Decimals.txt" ] || [ ! -f "deployed_addresses/subnet_NativeTokenRemote.txt" ]; then
        print_error "Token contract addresses not found."
        return 1
    fi
    
    local deployer_address=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY")
    local fuji_token=$(cat deployed_addresses/fuji_ExampleERC20Decimals.txt)
    local subnet_token=$(cat deployed_addresses/subnet_NativeTokenRemote.txt)
    
    # Check Fuji ERC20 balance
    local fuji_balance=$(cast call --rpc-url "$FUJI_RPC_URL" "$fuji_token" "balanceOf(address)" "$deployer_address")
    local fuji_balance_dec=$(cast --to-dec "$fuji_balance")
    
    # Check Subnet AVAX balance
    local subnet_balance=$(cast call --rpc-url "$SUBNET_RPC_URL" "$subnet_token" "balanceOf(address)" "$deployer_address")
    local subnet_balance_dec=$(cast --to-dec "$subnet_balance")
    
    print_status "Fuji ERC20 balance: $fuji_balance_dec"
    print_status "Subnet AVAX balance: $subnet_balance_dec"
    
    if [ "$fuji_balance_dec" -gt 0 ]; then
        print_success "Fuji tokens available for transfer"
    else
        print_warning "No Fuji tokens available"
    fi
}

# Function to check recent events
check_recent_events() {
    print_step "Checking recent contract events..."
    
    if [ ! -f "deployed_addresses/fuji_ERC20TokenHome.txt" ]; then
        print_error "TokenHome address not found."
        return 1
    fi
    
    local fuji_token_home=$(cat deployed_addresses/fuji_ERC20TokenHome.txt)
    
    # Get recent events (last 10 blocks)
    local current_block=$(cast block-number --rpc-url "$FUJI_RPC_URL")
    local from_block=$((current_block - 10))
    
    print_status "Checking events from block $from_block to $current_block"
    
    # Check for CollateralAdded events
    local collateral_events=$(cast logs \
        --rpc-url "$FUJI_RPC_URL" \
        --from-block "$from_block" \
        --to-block "$current_block" \
        --address "$fuji_token_home" \
        --topic "0x" 2>/dev/null | grep "CollateralAdded" || true)
    
    if [ -n "$collateral_events" ]; then
        print_success "Found CollateralAdded events"
        echo "$collateral_events"
    else
        print_status "No recent CollateralAdded events found"
    fi
}

# Function to check relayer status
check_relayer_status() {
    print_step "Checking relayer status..."
    
    # Check if relayer is running (basic check)
    if pgrep -f "awm-relayer" > /dev/null; then
        print_success "AWM relayer process is running"
    else
        print_warning "AWM relayer process not found"
        print_status "You may need to start the relayer manually"
    fi
    
    # Check relayer logs if available
    if [ -f "relayer/awm-relayer.log" ]; then
        print_status "Recent relayer logs:"
        tail -n 10 relayer/awm-relayer.log
    fi
}

# Function to show next steps
show_next_steps() {
    print_step "Recommended next steps:"
    echo ""
    
    if ! check_contracts_deployed > /dev/null 2>&1; then
        echo "1. 🚀 Deploy contracts: ./scripts/test_from_scratch.sh"
    elif ! check_registration_status > /dev/null 2>&1; then
        echo "1. ⏳ Wait for registration to complete"
        echo "2. 🔄 Check again in a few minutes"
    elif ! check_collateral_status > /dev/null 2>&1; then
        echo "1. 💰 Add collateral: ./scripts/test_from_scratch.sh"
    else
        echo "1. ✅ System is ready for transfers!"
        echo "2. 🔄 Test cross-chain transfer: ./scripts/test_from_scratch.sh"
        echo "3. 📊 Monitor balances and events"
    fi
    
    echo ""
    echo "Useful commands:"
    echo "  - Monitor progress: ./scripts/monitor_test_progress.sh"
    echo "  - Reset system: ./scripts/test_from_scratch.sh --reset"
    echo "  - Check balances: cast call --rpc-url \$FUJI_RPC_URL <token_address> 'balanceOf(address)' <your_address>"
}

# Main function
main() {
    echo -e "${CYAN}"
    echo "=================================================================="
    echo "ICTT TEST PROGRESS MONITORING"
    echo "=================================================================="
    echo -e "${NC}"
    
    echo ""
    
    # Check each component
    check_contracts_deployed
    echo ""
    
    check_registration_status
    echo ""
    
    check_collateral_status
    echo ""
    
    check_balances
    echo ""
    
    check_recent_events
    echo ""
    
    check_relayer_status
    echo ""
    
    show_next_steps
}

# Run main function
main "$@" 