#!/usr/bin/env bash
# Copyright (C) 2024, Ava Labs, Inc. All rights reserved.
# See the file LICENSE for licensing terms.

set -e

# =============================================================================
# AVALANCHE INTERCHAIN TOKEN TRANSFER (ICTT) DEPLOYMENT SCRIPT
# =============================================================================
# This script deploys the complete ICTT infrastructure:
# 1. TeleporterRegistry (both chains)
# 2. TeleporterMessenger (both chains) 
# 3. ERC20TokenHome (Fuji C-Chain)
# 4. ERC20TokenRemote (Subnet)
# 5. Register remote contracts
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

# Function to check if required environment variables are set
check_env_vars() {
    local required_vars=(
        "FUJI_RPC_URL"
        "SUBNET_RPC_URL" 
        "DEPLOYER_PRIVATE_KEY"
        "FUJI_CHAIN_ID"
        "SUBNET_CHAIN_ID"
        "TOKEN_NAME"
        "TOKEN_SYMBOL"
        "TOKEN_DECIMALS"
    )
    
    for var in "${required_vars[@]}"; do
        if [ -z "${!var}" ]; then
            print_error "Required environment variable $var is not set"
            exit 1
        fi
    done
}

# Function to deploy contract and save address
deploy_contract() {
    local contract_path=$1
    local rpc_url=$2
    local chain_name=$3
    local constructor_args=$4
    
    print_status "Deploying $contract_path to $chain_name..."
    
    # Deploy the contract
    if [ -n "$constructor_args" ]; then
        local output=$(forge create \
            --rpc-url "$rpc_url" \
            --private-key "$DEPLOYER_PRIVATE_KEY" \
            --gas-limit "$GAS_LIMIT" \
            --gas-price "$GAS_PRICE" \
            --broadcast \
            "$contract_path" \
            $constructor_args)
    else
        local output=$(forge create \
            --rpc-url "$rpc_url" \
            --private-key "$DEPLOYER_PRIVATE_KEY" \
            --gas-limit "$GAS_LIMIT" \
            --gas-price "$GAS_PRICE" \
            --broadcast \
            "$contract_path")
    fi
    
    # Extract contract address
    local contract_address=$(echo "$output" | grep "Deployed to:" | awk '{print $3}')
    
    if [ -z "$contract_address" ]; then
        print_error "Failed to deploy $contract_path to $chain_name"
        echo "$output"
        exit 1
    fi
    
    # Extract contract name for file saving
    local contract_name=$(echo "$contract_path" | sed 's/.*://')
    print_success "$contract_name deployed to $chain_name at: $contract_address"
    
    # Save address to file
    echo "$contract_address" > "deployed_addresses/${chain_name}_${contract_name}.txt"
    
    echo "$contract_address"
}

# Function to verify contract
verify_contract() {
    local contract_name=$1
    local contract_address=$2
    local rpc_url=$3
    local chain_name=$4
    local constructor_args=$5
    
    if [ "$VERIFY_CONTRACTS" = "true" ]; then
        print_status "Skipping verification for $contract_name on $chain_name (can be done manually later)..."
        # Verification disabled for now due to configuration complexity
        # forge verify-contract \
        #     --chain-id "$(echo $rpc_url | grep -o '[0-9]\+' | head -1)" \
        #     --compiler-version "0.8.25" \
        #     --constructor-args "$constructor_args" \
        #     "$contract_address" \
        #     "$contract_name" || print_warning "Verification failed for $contract_name"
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

# Main deployment function
main() {
    print_status "Starting ICTT deployment..."
    
    # Check environment variables
    check_env_vars
    
    # Create deployed_addresses directory
    mkdir -p deployed_addresses
    
    # Build contracts
    print_status "Building contracts..."
    forge build --skip test
    
    # =============================================================================
    # STEP 1: Deploy TeleporterRegistry on both chains
    # =============================================================================
    print_status "Step 1: Deploying TeleporterRegistry on both chains..."
    
    # Deploy TeleporterRegistry on Fuji (with empty initial entries)
fuji_registry=$(deploy_contract "contracts/teleporter/registry/TeleporterRegistry.sol:TeleporterRegistry" "$FUJI_RPC_URL" "fuji" "--constructor-args []")
verify_contract "TeleporterRegistry" "$fuji_registry" "$FUJI_RPC_URL" "fuji" "[]"

# Deploy TeleporterRegistry on Subnet (with empty initial entries)
subnet_registry=$(deploy_contract "contracts/teleporter/registry/TeleporterRegistry.sol:TeleporterRegistry" "$SUBNET_RPC_URL" "subnet" "--constructor-args []")
verify_contract "TeleporterRegistry" "$subnet_registry" "$SUBNET_RPC_URL" "subnet" "[]"
    
    # =============================================================================
    # STEP 2: Deploy TeleporterMessenger on both chains
    # =============================================================================
    print_status "Step 2: Deploying TeleporterMessenger on both chains..."
    
    # Deploy TeleporterMessenger on Fuji
fuji_messenger=$(deploy_contract "contracts/teleporter/TeleporterMessenger.sol:TeleporterMessenger" "$FUJI_RPC_URL" "fuji")
verify_contract "TeleporterMessenger" "$fuji_messenger" "$FUJI_RPC_URL" "fuji"

# Deploy TeleporterMessenger on Subnet
subnet_messenger=$(deploy_contract "contracts/teleporter/TeleporterMessenger.sol:TeleporterMessenger" "$SUBNET_RPC_URL" "subnet")
verify_contract "TeleporterMessenger" "$subnet_messenger" "$SUBNET_RPC_URL" "subnet"
    
    # =============================================================================
# STEP 3: Deploy ERC20TokenHome on Fuji C-Chain
# =============================================================================
print_status "Step 3: Deploying ERC20TokenHome on Fuji C-Chain..."

# Deploy ERC20 token first (if not using existing)
if [ "$EXISTING_TOKEN_ADDRESS" = "0x0000000000000000000000000000000000000000" ]; then
    print_status "Deploying new ERC20 token on Fuji..."
    token_address=$(deploy_contract "contracts/ictt/mocks/ExampleERC20Decimals.sol:ExampleERC20Decimals" "$FUJI_RPC_URL" "fuji" \
        "--constructor-args '$TOKEN_NAME' '$TOKEN_SYMBOL' $TOKEN_DECIMALS $TOKEN_INITIAL_SUPPLY")
else
    token_address="$EXISTING_TOKEN_ADDRESS"
    print_status "Using existing token at: $token_address"
fi

# Deploy ERC20TokenHome
fuji_token_home=$(deploy_contract "contracts/ictt/TokenHome/ERC20TokenHome.sol:ERC20TokenHome" "$FUJI_RPC_URL" "fuji" \
    "--constructor-args $fuji_registry $DEPLOYER_ADDRESS $MIN_TELEPORTER_VERSION $token_address $TOKEN_DECIMALS")
verify_contract "ERC20TokenHome" "$fuji_token_home" "$FUJI_RPC_URL" "fuji" \
    "$fuji_registry $DEPLOYER_ADDRESS $MIN_TELEPORTER_VERSION $token_address $TOKEN_DECIMALS"

# =============================================================================
# STEP 4: Deploy NativeTokenRemote on Subnet
# =============================================================================
print_status "Step 4: Deploying NativeTokenRemote on Subnet..."

# Deploy NativeTokenRemote with native asset symbol "AVAX"
subnet_token_remote=$(deploy_contract "contracts/ictt/TokenRemote/NativeTokenRemote.sol:NativeTokenRemote" "$SUBNET_RPC_URL" "subnet" \
    "--constructor-args \"($subnet_registry,$DEPLOYER_ADDRESS,$MIN_TELEPORTER_VERSION,$FUJI_BLOCKCHAIN_ID,$fuji_token_home,18)\" \"AVAX\" 0 0")
verify_contract "NativeTokenRemote" "$subnet_token_remote" "$SUBNET_RPC_URL" "subnet" \
    "($subnet_registry,$DEPLOYER_ADDRESS,$MIN_TELEPORTER_VERSION,$FUJI_BLOCKCHAIN_ID,$fuji_token_home,18) AVAX 0 0"
    
    # =============================================================================
    # STEP 5: Register remote contracts
    # =============================================================================
    print_status "Step 5: Registering remote contracts..."
    
    # Register remote with home (this would typically be done through contract calls)
    print_status "Registering ERC20TokenRemote with ERC20TokenHome..."
    
    # This is a placeholder - actual registration would require contract calls
    print_warning "Manual registration required: Call registerRemote on ERC20TokenHome with remote contract details"
    
    # =============================================================================
    # DEPLOYMENT SUMMARY
    # =============================================================================
    print_success "ICTT deployment completed!"
    echo ""
    echo "Deployed Contract Addresses:"
    echo "============================"
    echo "Fuji C-Chain:"
echo "  TeleporterRegistry: $fuji_registry"
echo "  TeleporterMessenger: $fuji_messenger"
echo "  ERC20Token: $token_address"
echo "  ERC20TokenHome: $fuji_token_home"
echo ""
echo "Subnet:"
echo "  TeleporterRegistry: $subnet_registry"
echo "  TeleporterMessenger: $subnet_messenger"
echo "  NativeTokenRemote: $subnet_token_remote"
    echo ""
    echo "Next Steps:"
    echo "1. Register the remote contract with the home contract"
    echo "2. Set up a relayer for cross-chain communication"
    echo "3. Test the token bridge functionality"
    echo ""
    echo "Contract addresses have been saved to the deployed_addresses/ directory"
}

# Run main function
main "$@" 