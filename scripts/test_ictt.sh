#!/usr/bin/env bash
# Copyright (C) 2024, Ava Labs, Inc. All rights reserved.
# See the file LICENSE for licensing terms.

set -e

# =============================================================================
# ICTT TESTING SCRIPT
# =============================================================================
# This script tests the ICTT deployment by performing cross-chain token transfers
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

# Function to read contract address from file
read_contract_address() {
    local file_path=$1
    if [ -f "$file_path" ]; then
        cat "$file_path"
    else
        print_error "Contract address file not found: $file_path"
        exit 1
    fi
}

# Function to get token balance
get_token_balance() {
    local token_address=$1
    local wallet_address=$2
    local rpc_url=$3
    local chain_name=$4
    
    print_status "Getting token balance on $chain_name..."
    
    local balance=$(cast call \
        --rpc-url "$rpc_url" \
        "$token_address" \
        "balanceOf(address)" \
        "$wallet_address")
    
    echo "$balance"
}

# Function to send tokens cross-chain
send_tokens_cross_chain() {
    local token_home_address=$1
    local destination_blockchain_id=$2
    local destination_address=$3
    local amount=$4
    local rpc_url=$5
    local chain_name=$6
    
    print_status "Sending $amount tokens from $chain_name to destination..."
    
    local output=$(cast send \
        --rpc-url "$rpc_url" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --gas-limit "$GAS_LIMIT" \
        --gas-price "$GAS_PRICE" \
        "$token_home_address" \
        "send(bytes32,address,uint256,uint256,address,address)" \
        "$destination_blockchain_id" \
        "$destination_address" \
        "$amount" \
        "0" \
        "0x0000000000000000000000000000000000000000" \
        "0x0000000000000000000000000000000000000000")
    
    # Extract transaction hash
    local tx_hash=$(echo "$output" | grep "blockHash" | head -1 | sed 's/.*"blockHash":"\([^"]*\)".*/\1/')
    
    if [ -n "$tx_hash" ]; then
        print_success "Cross-chain transfer initiated: $tx_hash"
        echo "$tx_hash"
    else
        print_error "Failed to initiate cross-chain transfer"
        echo "$output"
        exit 1
    fi
}

# Function to wait for transaction
wait_for_tx() {
    local tx_hash=$1
    local rpc_url=$2
    local chain_name=$3
    
    print_status "Waiting for transaction $tx_hash on $chain_name..."
    
    # Wait for transaction to be mined
    while true; do
        local receipt=$(cast receipt "$tx_hash" --rpc-url "$rpc_url" 2>/dev/null || echo "")
        if [ -n "$receipt" ]; then
            print_success "Transaction $tx_hash confirmed on $chain_name"
            break
        fi
        sleep 2
    done
}

# Function to check if relayer is running
check_relayer() {
    print_warning "This script assumes you have a relayer running for cross-chain communication"
    print_status "Make sure your relayer is configured and running before testing"
    echo ""
    read -p "Is your relayer running? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_error "Please start your relayer before running this test"
        exit 1
    fi
}

# Main test function
main() {
    print_status "Starting ICTT testing..."
    
    # Check if deployed_addresses directory exists
    if [ ! -d "deployed_addresses" ]; then
        print_error "deployed_addresses directory not found. Please run deploy_ictt.sh first."
        exit 1
    fi
    
    # Check if relayer is running
    check_relayer
    
    # Read contract addresses
    print_status "Reading deployed contract addresses..."
    
    # Fuji C-Chain addresses
fuji_token_home=$(read_contract_address "deployed_addresses/fuji_ERC20TokenHome.txt")
fuji_token=$(read_contract_address "deployed_addresses/fuji_ExampleERC20Decimals.txt")

# Subnet addresses
subnet_token_remote=$(read_contract_address "deployed_addresses/subnet_NativeTokenRemote.txt")
    
    print_success "Contract addresses loaded successfully"
    
    # Get deployer address from private key
    deployer_address=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY")
    print_status "Deployer address: $deployer_address"
    
    # =============================================================================
    # STEP 1: Check initial balances
    # =============================================================================
    print_status "Step 1: Checking initial token balances..."
    
    # Check Fuji C-Chain ERC20 token balance
fuji_balance=$(get_token_balance "$fuji_token" "$deployer_address" "$FUJI_RPC_URL" "Fuji C-Chain")
print_success "Fuji C-Chain ERC20 token balance: $fuji_balance"
    
    # Check Subnet balance
    subnet_balance=$(get_token_balance "$subnet_token_remote" "$deployer_address" "$SUBNET_RPC_URL" "Subnet")
    print_success "Subnet token balance: $subnet_balance"
    
    # =============================================================================
    # STEP 2: Test cross-chain transfer (Fuji -> Subnet)
    # =============================================================================
    print_status "Step 2: Testing cross-chain transfer from Fuji C-Chain to Subnet..."
    
    # Amount to transfer (1 token with 18 decimals)
    transfer_amount="1000000000000000000"
    
    # Send tokens from Fuji to Subnet
    fuji_tx=$(send_tokens_cross_chain \
        "$fuji_token_home" \
        "$SUBNET_BLOCKCHAIN_ID" \
        "$deployer_address" \
        "$transfer_amount" \
        "$FUJI_RPC_URL" \
        "Fuji C-Chain")
    
    wait_for_tx "$fuji_tx" "$FUJI_RPC_URL" "Fuji C-Chain"
    
    # Wait for cross-chain message to be processed
    print_status "Waiting for cross-chain message to be processed by relayer..."
    print_warning "This may take several minutes depending on your relayer configuration"
    
    # Sleep to allow time for cross-chain processing
    sleep 30
    
    # =============================================================================
    # STEP 3: Check balances after transfer
    # =============================================================================
    print_status "Step 3: Checking balances after cross-chain transfer..."
    
    # Check Fuji C-Chain ERC20 token balance after transfer
fuji_balance_after=$(get_token_balance "$fuji_token" "$deployer_address" "$FUJI_RPC_URL" "Fuji C-Chain")
print_success "Fuji C-Chain ERC20 token balance after transfer: $fuji_balance_after"
    
    # Check Subnet balance after transfer
    subnet_balance_after=$(get_token_balance "$subnet_token_remote" "$deployer_address" "$SUBNET_RPC_URL" "Subnet")
    print_success "Subnet token balance after transfer: $subnet_balance_after"
    
    # =============================================================================
    # STEP 4: Test cross-chain transfer (Subnet -> Fuji)
    # =============================================================================
    print_status "Step 4: Testing cross-chain transfer from Subnet to Fuji C-Chain..."
    
    # Send tokens from Subnet to Fuji
    subnet_tx=$(send_tokens_cross_chain \
        "$subnet_token_remote" \
        "$FUJI_BLOCKCHAIN_ID" \
        "$deployer_address" \
        "$transfer_amount" \
        "$SUBNET_RPC_URL" \
        "Subnet")
    
    wait_for_tx "$subnet_tx" "$SUBNET_RPC_URL" "Subnet"
    
    # Wait for cross-chain message to be processed
    print_status "Waiting for cross-chain message to be processed by relayer..."
    sleep 30
    
    # =============================================================================
    # STEP 5: Final balance check
    # =============================================================================
    print_status "Step 5: Final balance check..."
    
    # Check final balances
fuji_balance_final=$(get_token_balance "$fuji_token" "$deployer_address" "$FUJI_RPC_URL" "Fuji C-Chain")
subnet_balance_final=$(get_token_balance "$subnet_token_remote" "$deployer_address" "$SUBNET_RPC_URL" "Subnet")

print_success "Final Fuji C-Chain ERC20 token balance: $fuji_balance_final"
print_success "Final Subnet AVAX token balance: $subnet_balance_final"
    
    # =============================================================================
    # TEST SUMMARY
    # =============================================================================
    print_success "ICTT testing completed!"
    echo ""
    echo "Test Summary:"
    echo "============="
    echo "✅ Initial balance check completed"
    echo "✅ Cross-chain transfer (Fuji -> Subnet) initiated"
    echo "✅ Cross-chain transfer (Subnet -> Fuji) initiated"
    echo "✅ Final balance check completed"
    echo ""
    echo "Transaction Details:"
    echo "==================="
    echo "Fuji -> Subnet transfer: $fuji_tx"
    echo "Subnet -> Fuji transfer: $subnet_tx"
    echo ""
    echo "Balance Changes:"
echo "================"
echo "Fuji C-Chain (ERC20 Token): $fuji_balance -> $fuji_balance_final"
echo "Subnet (AVAX Token): $subnet_balance -> $subnet_balance_final"
    echo ""
    print_warning "Note: Cross-chain transfers require a relayer to process messages"
    print_warning "Make sure your relayer is running and properly configured"
}

# Run main function
main "$@" 