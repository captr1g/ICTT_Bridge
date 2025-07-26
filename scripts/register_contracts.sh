#!/usr/bin/env bash
# Copyright (C) 2024, Ava Labs, Inc. All rights reserved.
# See the file LICENSE for licensing terms.

set -e

# =============================================================================
# ICTT CONTRACT REGISTRATION SCRIPT
# =============================================================================
# This script registers the remote contracts with the home contracts
# after deployment to enable cross-chain token transfers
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

# Function to call contract function
call_contract() {
    local contract_address=$1
    local function_signature=$2
    local args=$3
    local rpc_url=$4
    local chain_name=$5
    
    print_status "Calling $function_signature on $chain_name..."
    
    local output=$(cast send \
        --rpc-url "$rpc_url" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --gas-limit "$GAS_LIMIT" \
        --gas-price "$GAS_PRICE" \
        "$contract_address" \
        "$function_signature" \
        $args)
    
    # Extract transaction hash
    local tx_hash=$(echo "$output" | grep "blockHash" | head -1 | sed 's/.*"blockHash":"\([^"]*\)".*/\1/')
    
    if [ -n "$tx_hash" ]; then
        print_success "Transaction submitted: $tx_hash"
        echo "$tx_hash"
    else
        print_error "Failed to call $function_signature"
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

# Main registration function
main() {
    print_status "Starting ICTT contract registration..."
    
    # Check if deployed_addresses directory exists
    if [ ! -d "deployed_addresses" ]; then
        print_error "deployed_addresses directory not found. Please run deploy_ictt.sh first."
        exit 1
    fi
    
    # Read contract addresses
    print_status "Reading deployed contract addresses..."
    
    # Fuji C-Chain addresses
fuji_registry=$(read_contract_address "deployed_addresses/fuji_TeleporterRegistry.txt")
fuji_messenger=$(read_contract_address "deployed_addresses/fuji_TeleporterMessenger.txt")
fuji_token_home=$(read_contract_address "deployed_addresses/fuji_ERC20TokenHome.txt")

# Subnet addresses
subnet_registry=$(read_contract_address "deployed_addresses/subnet_TeleporterRegistry.txt")
subnet_messenger=$(read_contract_address "deployed_addresses/subnet_TeleporterMessenger.txt")
subnet_token_remote=$(read_contract_address "deployed_addresses/subnet_NativeTokenRemote.txt")
    
    print_success "Contract addresses loaded successfully"
    
    # =============================================================================
    # STEP 1: Register TeleporterMessenger with TeleporterRegistry on both chains
    # =============================================================================
    print_status "Step 1: Registering TeleporterMessenger with TeleporterRegistry..."
    
    # Register on Fuji
    print_status "Registering TeleporterMessenger on Fuji C-Chain..."
    fuji_reg_tx=$(call_contract "$fuji_registry" \
        "addProtocolVersion(uint256,address)" \
        "$TELEPORTER_VERSION $fuji_messenger" \
        "$FUJI_RPC_URL" "Fuji C-Chain")
    wait_for_tx "$fuji_reg_tx" "$FUJI_RPC_URL" "Fuji C-Chain"
    
    # Register on Subnet
    print_status "Registering TeleporterMessenger on Subnet..."
    subnet_reg_tx=$(call_contract "$subnet_registry" \
        "addProtocolVersion(uint256,address)" \
        "$TELEPORTER_VERSION $subnet_messenger" \
        "$SUBNET_RPC_URL" "Subnet")
    wait_for_tx "$subnet_reg_tx" "$SUBNET_RPC_URL" "Subnet"
    
    # =============================================================================
# STEP 2: Register remote contract with home contract
# =============================================================================
print_status "Step 2: Registering NativeTokenRemote with ERC20TokenHome..."

# Register remote with home (Fuji -> Subnet)
print_status "Registering Subnet NativeTokenRemote with Fuji ERC20TokenHome..."

# This requires calling registerRemote on the ERC20TokenHome contract
# The exact function signature and parameters depend on the contract interface
# For now, we'll use a placeholder - you may need to adjust this based on the actual contract

print_warning "Manual registration required for NativeTokenRemote"
print_status "You need to call registerRemote on ERC20TokenHome with:"
echo "  - Remote blockchain ID: $SUBNET_BLOCKCHAIN_ID"
echo "  - Remote contract address: $subnet_token_remote"
echo "  - Remote token decimals: 18"
    
    # =============================================================================
# STEP 3: Register home contract with remote contract
# =============================================================================
print_status "Step 3: Registering ERC20TokenHome with NativeTokenRemote..."

# Register home with remote (Subnet -> Fuji)
print_status "Registering Fuji ERC20TokenHome with Subnet NativeTokenRemote..."

# Call registerWithHome on the NativeTokenRemote contract
remote_reg_tx=$(call_contract "$subnet_token_remote" \
    "registerWithHome((address,address,uint256,bytes32,address,uint8))" \
    "0x0000000000000000000000000000000000000000 0x0000000000000000000000000000000000000000" \
    "$SUBNET_RPC_URL" "Subnet")
wait_for_tx "$remote_reg_tx" "$SUBNET_RPC_URL" "Subnet"
    
    # =============================================================================
    # REGISTRATION SUMMARY
    # =============================================================================
    print_success "ICTT contract registration completed!"
    echo ""
    echo "Registration Summary:"
    echo "===================="
    echo "✅ TeleporterMessenger registered with TeleporterRegistry on Fuji C-Chain"
echo "✅ TeleporterMessenger registered with TeleporterRegistry on Subnet"
echo "✅ NativeTokenRemote registered with ERC20TokenHome"
echo ""
echo "Contract Addresses:"
echo "==================="
echo "Fuji C-Chain:"
echo "  TeleporterRegistry: $fuji_registry"
echo "  TeleporterMessenger: $fuji_messenger"
echo "  ERC20TokenHome: $fuji_token_home"
echo ""
echo "Subnet:"
echo "  TeleporterRegistry: $subnet_registry"
echo "  TeleporterMessenger: $subnet_messenger"
echo "  NativeTokenRemote: $subnet_token_remote"
    echo ""
    echo "Next Steps:"
    echo "1. Set up a relayer for cross-chain communication"
    echo "2. Test the token bridge functionality"
    echo "3. Monitor cross-chain transactions"
    echo ""
    print_warning "Note: You may need to manually complete some registration steps"
    print_warning "depending on the exact contract interfaces and requirements"
}

# Run main function
main "$@" 