#!/usr/bin/env bash
# Copyright (C) 2024, Ava Labs, Inc. All rights reserved.
# See the file LICENSE for licensing terms.

set -e

# =============================================================================
# ICTT COMPREHENSIVE TESTING SCRIPT - FROM SCRATCH
# =============================================================================
# This script tests the complete ICTT infrastructure from the beginning:
# 1. Environment validation
# 2. Contract deployment
# 3. Contract registration
# 4. Collateral addition
# 5. Cross-chain transfer testing
# 6. Cleanup and reset options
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
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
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

print_step() {
    echo -e "${PURPLE}[STEP]${NC} $1"
}

print_test() {
    echo -e "${CYAN}[TEST]${NC} $1"
}

# Function to check if required environment variables are set
check_env_vars() {
    print_step "Checking environment variables..."
    
    local required_vars=(
        "FUJI_RPC_URL"
        "SUBNET_RPC_URL" 
        "DEPLOYER_PRIVATE_KEY"
        "FUJI_CHAIN_ID"
        "SUBNET_CHAIN_ID"
        "TOKEN_NAME"
        "TOKEN_SYMBOL"
        "TOKEN_DECIMALS"
        "FUJI_BLOCKCHAIN_ID"
        "SUBNET_BLOCKCHAIN_ID"
    )
    
    local missing_vars=()
    for var in "${required_vars[@]}"; do
        if [ -z "${!var}" ]; then
            missing_vars+=("$var")
        fi
    done
    
    if [ ${#missing_vars[@]} -gt 0 ]; then
        print_error "Missing required environment variables:"
        for var in "${missing_vars[@]}"; do
            echo "  - $var"
        done
        exit 1
    fi
    
    print_success "All required environment variables are set"
}

# Function to check network connectivity
check_network_connectivity() {
    print_step "Checking network connectivity..."
    
    # Check Fuji connectivity
    if curl -s -X POST -H "Content-Type: application/json" --data '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' "$FUJI_RPC_URL" > /dev/null 2>&1; then
        print_success "Fuji network is accessible"
    else
        print_error "Cannot connect to Fuji network at $FUJI_RPC_URL"
        exit 1
    fi
    
    # Check Subnet connectivity
    if curl -s -X POST -H "Content-Type: application/json" --data '{"jsonrpc":"2.0","method":"eth_chainId","params":[],"id":1}' "$SUBNET_RPC_URL" > /dev/null 2>&1; then
        print_success "Subnet network is accessible"
    else
        print_error "Cannot connect to Subnet network at $SUBNET_RPC_URL"
        exit 1
    fi
}

# Function to check account balance
check_account_balance() {
    print_step "Checking deployer account balance..."
    
    local deployer_address=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY")
    print_status "Deployer address: $deployer_address"
    
    # Check Fuji balance
    local fuji_balance=$(cast balance --rpc-url "$FUJI_RPC_URL" "$deployer_address")
    local fuji_balance_eth=$(cast --to-dec "$fuji_balance" | awk '{print $1/1000000000000000000}')
    print_status "Fuji balance: $fuji_balance_eth AVAX"
    
    if [ "$(echo "$fuji_balance_eth < 0.1" | bc -l)" -eq 1 ]; then
        print_warning "Low Fuji balance. Please ensure you have at least 0.1 AVAX for testing"
    fi
    
    # Check Subnet balance
    local subnet_balance=$(cast balance --rpc-url "$SUBNET_RPC_URL" "$deployer_address")
    local subnet_balance_eth=$(cast --to-dec "$subnet_balance" | awk '{print $1/1000000000000000000}')
    print_status "Subnet balance: $subnet_balance_eth AVAX"
    
    if [ "$(echo "$subnet_balance_eth < 0.1" | bc -l)" -eq 1 ]; then
        print_warning "Low Subnet balance. Please ensure you have at least 0.1 AVAX for testing"
    fi
}

# Function to clean up previous deployment
cleanup_previous_deployment() {
    print_step "Cleaning up previous deployment..."
    
    if [ -d "deployed_addresses" ]; then
        print_status "Removing previous deployed addresses..."
        rm -rf deployed_addresses
    fi
    
    if [ -d "cache" ]; then
        print_status "Clearing Foundry cache..."
        forge clean
    fi
    
    print_success "Cleanup completed"
}

# Function to build contracts
build_contracts() {
    print_step "Building contracts..."
    
    if forge build --skip test; then
        print_success "Contracts built successfully"
    else
        print_error "Contract build failed"
        exit 1
    fi
}

# Function to deploy contract and save address
deploy_contract() {
    local contract_path=$1
    local rpc_url=$2
    local chain_name=$3
    local constructor_args=$4
    local contract_name=$5
    
    # Deploy the contract
    if [ -n "$constructor_args" ]; then
        local output=$(forge create \
            --rpc-url "$rpc_url" \
            --private-key "$DEPLOYER_PRIVATE_KEY" \
            --broadcast \
            "$contract_path" \
            $constructor_args 2>/dev/null)
    else
        local output=$(forge create \
            --rpc-url "$rpc_url" \
            --private-key "$DEPLOYER_PRIVATE_KEY" \
            --broadcast \
            "$contract_path" 2>/dev/null)
    fi
    
    # Extract contract address
    local contract_address=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$contract_address" ]; then
        print_error "Failed to deploy $contract_name"
        echo "$output"
        exit 1
    fi
    
    # Save address to file
    echo "$contract_address" > "deployed_addresses/${chain_name}_${contract_name}.txt"
    
    print_success "$contract_name deployed to: $contract_address" >&2
    echo "$contract_address"
}

# Function to deploy all contracts
deploy_all_contracts() {
    print_step "Deploying all contracts..."
    
    # Create deployed_addresses directory
    mkdir -p deployed_addresses
    
    # Step 1: Deploy TeleporterMessenger on both chains first
    print_test "Deploying TeleporterMessenger on Fuji..."
    fuji_messenger=$(deploy_contract "contracts/teleporter/TeleporterMessenger.sol:TeleporterMessenger" "$FUJI_RPC_URL" "fuji" "" "TeleporterMessenger")
    
    print_test "Deploying TeleporterMessenger on Subnet..."
    subnet_messenger=$(deploy_contract "contracts/teleporter/TeleporterMessenger.sol:TeleporterMessenger" "$SUBNET_RPC_URL" "subnet" "" "TeleporterMessenger")
    
    # Step 2: Deploy TeleporterRegistry with initial entries pointing to the messengers
    print_test "Deploying TeleporterRegistry on Fuji..."
    print_status "Deploying TeleporterRegistry to fuji..."
    
    # Deploy TeleporterRegistry with initial entry
    local output=$(forge create \
        --rpc-url "$FUJI_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --broadcast \
        contracts/teleporter/registry/TeleporterRegistry.sol:TeleporterRegistry \
        --constructor-args "[(1,$fuji_messenger)]")
    
    # Extract contract address
    fuji_registry=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$fuji_registry" ]; then
        print_error "Failed to deploy TeleporterRegistry on Fuji"
        echo "$output"
        exit 1
    fi
    
    # Save address to file
    echo "$fuji_registry" > "deployed_addresses/fuji_TeleporterRegistry.txt"
    print_success "TeleporterRegistry deployed to fuji: $fuji_registry" >&2
    
    print_test "Deploying TeleporterRegistry on Subnet..."
    print_status "Deploying TeleporterRegistry to subnet..."
    
    # Deploy TeleporterRegistry with initial entry
    local output=$(forge create \
        --rpc-url "$SUBNET_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --broadcast \
        contracts/teleporter/registry/TeleporterRegistry.sol:TeleporterRegistry \
        --constructor-args "[(1,$subnet_messenger)]")
    
    # Extract contract address
    subnet_registry=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$subnet_registry" ]; then
        print_error "Failed to deploy TeleporterRegistry on Subnet"
        echo "$output"
        exit 1
    fi
    
    # Save address to file
    echo "$subnet_registry" > "deployed_addresses/subnet_TeleporterRegistry.txt"
    print_success "TeleporterRegistry deployed to subnet: $subnet_registry" >&2
    
    # Step 3: Deploy ERC20 token on Fuji
    print_test "Deploying ERC20 token on Fuji..."
    print_status "Deploying ExampleERC20Decimals to fuji..."
    
    # Deploy the ERC20 token directly with forge create (only takes decimals parameter)
    local output=$(forge create \
        --rpc-url "$FUJI_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --broadcast \
        contracts/ictt/mocks/ExampleERC20Decimals.sol:ExampleERC20Decimals \
        --constructor-args 18)
    
    # Extract contract address
    token_address=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$token_address" ]; then
        print_error "Failed to deploy ExampleERC20Decimals"
        echo "$output"
        exit 1
    fi
    
    # Save address to file
    echo "$token_address" > "deployed_addresses/fuji_ExampleERC20Decimals.txt"
    print_success "ExampleERC20Decimals deployed to: $token_address"
    
    # Step 4: Deploy ERC20TokenHome on Fuji
    print_test "Deploying ERC20TokenHome on Fuji..."
    print_status "Deploying ERC20TokenHome to fuji..."
    local deployer_address=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY")
    
    # Deploy the ERC20TokenHome directly with forge create
    local output=$(forge create \
        --rpc-url "$FUJI_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --broadcast \
        contracts/ictt/TokenHome/ERC20TokenHome.sol:ERC20TokenHome \
        --constructor-args $fuji_registry $deployer_address 1 $token_address 18)
    
    # Extract contract address
    fuji_token_home=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$fuji_token_home" ]; then
        print_error "Failed to deploy ERC20TokenHome"
        echo "$output"
        exit 1
    fi
    
    # Save address to file
    echo "$fuji_token_home" > "deployed_addresses/fuji_ERC20TokenHome.txt"
    print_success "ERC20TokenHome deployed to: $fuji_token_home"
    
    # Step 5: Deploy NativeTokenRemote on Subnet
    print_test "Deploying NativeTokenRemote on Subnet..."
    print_status "Deploying NativeTokenRemote to subnet..."
    
    # Deploy the NativeTokenRemote directly with forge create
    # Use a small initial reserve imbalance (1 token in wei)
    local output=$(forge create \
        --rpc-url "$SUBNET_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        --broadcast \
        contracts/ictt/TokenRemote/NativeTokenRemote.sol:NativeTokenRemote \
        --constructor-args "($subnet_registry,$deployer_address,1,$FUJI_BLOCKCHAIN_ID,$fuji_token_home,18)" "AVAX" 1000000000000000000 0)
    
    # Extract contract address
    subnet_token_remote=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$subnet_token_remote" ]; then
        print_error "Failed to deploy NativeTokenRemote"
        echo "$output"
        exit 1
    fi
    
    # Save address to file
    echo "$subnet_token_remote" > "deployed_addresses/subnet_NativeTokenRemote.txt"
    print_success "NativeTokenRemote deployed to: $subnet_token_remote"
    
    print_success "All contracts deployed successfully!"
    
    # Save all addresses to a summary file
    cat > deployed_addresses/deployment_summary.txt << EOF
ICTT Deployment Summary
=======================

Fuji C-Chain:
  TeleporterRegistry: $fuji_registry
  TeleporterMessenger: $fuji_messenger
  ExampleERC20Decimals: $token_address
  ERC20TokenHome: $fuji_token_home

Subnet:
  TeleporterRegistry: $subnet_registry
  TeleporterMessenger: $subnet_messenger
  NativeTokenRemote: $subnet_token_remote

Environment Variables:
  FUJI_BLOCKCHAIN_ID: $FUJI_BLOCKCHAIN_ID
  SUBNET_BLOCKCHAIN_ID: $SUBNET_BLOCKCHAIN_ID
  DEPLOYER_ADDRESS: $deployer_address
EOF
    
    print_success "Deployment summary saved to deployed_addresses/deployment_summary.txt"
}

# Function to test contract registration
test_registration() {
    print_step "Testing contract registration..."
    
    local fuji_token_home=$(cat deployed_addresses/fuji_ERC20TokenHome.txt)
    local subnet_token_remote=$(cat deployed_addresses/subnet_NativeTokenRemote.txt)
    
    print_test "Registering NativeTokenRemote with ERC20TokenHome..."
    
    # Send registration message from NativeTokenRemote
    local tx_hash=$(cast send \
        --rpc-url "$SUBNET_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        "$subnet_token_remote" \
        "registerWithHome((address,address,uint256,bytes32,address,uint8))" \
        "($(cat deployed_addresses/subnet_TeleporterRegistry.txt),$(cat deployed_addresses/subnet_TeleporterMessenger.txt),1,$FUJI_BLOCKCHAIN_ID,$fuji_token_home,18)" \
        --value 0)
    
    print_success "Registration transaction sent: $tx_hash"
    print_status "Waiting for registration to be processed..."
    
    # Wait for registration to complete
    local max_attempts=30
    local attempt=0
    
    while [ $attempt -lt $max_attempts ]; do
        sleep 10
        attempt=$((attempt + 1))
        
        # Check if registration is complete by trying to add collateral
        if cast call \
            --rpc-url "$FUJI_RPC_URL" \
            --private-key "$DEPLOYER_PRIVATE_KEY" \
            "$fuji_token_home" \
            "addCollateral(bytes32,address,uint256)" \
            "$SUBNET_BLOCKCHAIN_ID" \
            "$subnet_token_remote" \
            "1000000000000000000" > /dev/null 2>&1; then
            
            print_success "Registration completed successfully!"
            return 0
        fi
        
        print_status "Registration still pending... (attempt $attempt/$max_attempts)"
    done
    
    print_warning "Registration may still be processing. You can continue with manual verification."
    return 1
}

# Function to test collateral addition
test_add_collateral() {
    print_step "Testing collateral addition..."
    
    local fuji_token_home=$(cat deployed_addresses/fuji_ERC20TokenHome.txt)
    local subnet_token_remote=$(cat deployed_addresses/subnet_NativeTokenRemote.txt)
    local token_address=$(cat deployed_addresses/fuji_ExampleERC20Decimals.txt)
    
    # First, approve tokens for the TokenHome contract
    print_test "Approving ERC20 tokens for TokenHome..."
    local approve_tx=$(cast send \
        --rpc-url "$FUJI_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        "$token_address" \
        "approve(address,uint256)" \
        "$fuji_token_home" \
        "1000000000000000000000")
    
    print_success "Token approval transaction: $approve_tx"
    
    # Add collateral
    print_test "Adding collateral to TokenHome..."
    local collateral_tx=$(cast send \
        --rpc-url "$FUJI_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        "$fuji_token_home" \
        "addCollateral(bytes32,address,uint256)" \
        "$SUBNET_BLOCKCHAIN_ID" \
        "$subnet_token_remote" \
        "10000000000000000000")
    
    print_success "Collateral addition transaction: $collateral_tx"
    
    # Verify collateral was added
    sleep 5
    local collateral_needed=$(cast call \
        --rpc-url "$FUJI_RPC_URL" \
        "$fuji_token_home" \
        "getRemoteTokenTransferrerSettings(bytes32,address)(bool,uint256,uint256,bool)" \
        "$SUBNET_BLOCKCHAIN_ID" \
        "$subnet_token_remote" | cut -d' ' -f2)
    
    if [ "$collateral_needed" = "0" ]; then
        print_success "Collateral added successfully! Remote is fully collateralized."
    else
        print_warning "Collateral partially added. Remaining needed: $collateral_needed"
    fi
}

# Function to test cross-chain transfer
test_cross_chain_transfer() {
    print_step "Testing cross-chain transfer..."
    
    local fuji_token_home=$(cat deployed_addresses/fuji_ERC20TokenHome.txt)
    local subnet_token_remote=$(cat deployed_addresses/subnet_NativeTokenRemote.txt)
    local token_address=$(cat deployed_addresses/fuji_ExampleERC20Decimals.txt)
    local deployer_address=$(cast wallet address --private-key "$DEPLOYER_PRIVATE_KEY")
    
    # Check initial balances
    print_test "Checking initial balances..."
    local initial_fuji_balance=$(cast call --rpc-url "$FUJI_RPC_URL" "$token_address" "balanceOf(address)" "$deployer_address")
    local initial_subnet_balance=$(cast call --rpc-url "$SUBNET_RPC_URL" "$subnet_token_remote" "balanceOf(address)" "$deployer_address")
    
    print_status "Initial Fuji balance: $(cast --to-dec "$initial_fuji_balance")"
    print_status "Initial Subnet balance: $(cast --to-dec "$initial_subnet_balance")"
    
    # Execute cross-chain transfer
    print_test "Executing cross-chain transfer (Fuji → Subnet)..."
    local transfer_amount="1000000000000000000" # 1 token
    
    local transfer_tx=$(cast send \
        --rpc-url "$FUJI_RPC_URL" \
        --private-key "$DEPLOYER_PRIVATE_KEY" \
        "$fuji_token_home" \
        "send((bytes32,address,uint256,uint256,address,address),uint256)" \
        "($SUBNET_BLOCKCHAIN_ID,$deployer_address,$transfer_amount,0,0x0000000000000000000000000000000000000000,0x0000000000000000000000000000000000000000)" \
        "$transfer_amount")
    
    print_success "Transfer transaction sent: $transfer_tx"
    print_status "Waiting for transfer to complete..."
    
    # Wait for transfer to complete
    local max_attempts=30
    local attempt=0
    
    while [ $attempt -lt $max_attempts ]; do
        sleep 10
        attempt=$((attempt + 1))
        
        local current_subnet_balance=$(cast call --rpc-url "$SUBNET_RPC_URL" "$subnet_token_remote" "balanceOf(address)" "$deployer_address")
        
        if [ "$current_subnet_balance" != "$initial_subnet_balance" ]; then
            print_success "Cross-chain transfer completed successfully!"
            print_status "New Subnet balance: $(cast --to-dec "$current_subnet_balance")"
            return 0
        fi
        
        print_status "Transfer still processing... (attempt $attempt/$max_attempts)"
    done
    
    print_warning "Transfer may still be processing. Check manually later."
    return 1
}

# Function to show test results
show_test_results() {
    print_step "Test Results Summary"
    echo "======================"
    echo ""
    
    if [ -f "deployed_addresses/deployment_summary.txt" ]; then
        cat deployed_addresses/deployment_summary.txt
        echo ""
    fi
    
    print_success "ICTT system testing completed!"
    echo ""
    echo "Next steps:"
    echo "1. Monitor the relayer for message processing"
    echo "2. Check contract events for detailed status"
    echo "3. Run additional tests as needed"
    echo ""
    echo "To reset and start over, run: ./scripts/test_from_scratch.sh --reset"
}

# Function to reset everything
reset_system() {
    print_step "Resetting ICTT system..."
    
    print_warning "This will remove all deployed contracts and start fresh!"
    read -p "Are you sure you want to continue? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        cleanup_previous_deployment
        print_success "System reset completed. You can now run the script again."
    else
        print_status "Reset cancelled."
    fi
}

# Main function
main() {
    echo -e "${CYAN}"
    echo "=================================================================="
    echo "ICTT COMPREHENSIVE TESTING SCRIPT - FROM SCRATCH"
    echo "=================================================================="
    echo -e "${NC}"
    
    # Check if reset is requested
    if [ "$1" = "--reset" ]; then
        reset_system
        exit 0
    fi
    
    # Run all tests
    check_env_vars
    check_network_connectivity
    check_account_balance
    
    # Ask user if they want to clean up previous deployment
    if [ -d "deployed_addresses" ]; then
        print_warning "Previous deployment found!"
        read -p "Do you want to clean up and start fresh? (y/N): " -n 1 -r
        echo
        
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            cleanup_previous_deployment
        fi
    fi
    
    build_contracts
    deploy_all_contracts
    test_registration
    test_add_collateral
    test_cross_chain_transfer
    show_test_results
}

# Run main function
main "$@" 