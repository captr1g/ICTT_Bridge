#!/usr/bin/env node

/**
 * ICTT JavaScript Testing Script
 * 
 * This script tests the deployed ICTT contracts:
 * 1. Check initial balances
 * 2. Add collateral if needed
 * 3. Execute cross-chain transfers
 * 4. Verify final balances
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
require('dotenv').config();

class ICTTTester {
    constructor() {
        this.loadConfig();
        this.setupProviders();
        this.setupWallets();
        this.loadDeployedAddresses();
        this.parseArgs();
    }

    loadConfig() {
        this.config = {
            fuji: {
                rpcUrl: process.env.FUJI_RPC_URL,
                blockchainId: process.env.FUJI_BLOCKCHAIN_ID
            },
            subnet: {
                rpcUrl: process.env.SUBNET_RPC_URL,
                blockchainId: process.env.SUBNET_BLOCKCHAIN_ID
            },
            deployer: {
                privateKey: process.env.DEPLOYER_PRIVATE_KEY,
                address: process.env.DEPLOYER_ADDRESS
            }
        };
    }

    setupProviders() {
        this.providers = {
            fuji: new ethers.JsonRpcProvider(this.config.fuji.rpcUrl),
            subnet: new ethers.JsonRpcProvider(this.config.subnet.rpcUrl)
        };
    }

    setupWallets() {
        this.wallets = {
            fuji: new ethers.Wallet(this.config.deployer.privateKey, this.providers.fuji),
            subnet: new ethers.Wallet(this.config.deployer.privateKey, this.providers.subnet)
        };
    }

    loadDeployedAddresses() {
        try {
            this.addresses = {};
            const addressFiles = [
                'fuji_ERC20TokenHome.txt',
                'fuji_ExampleERC20Decimals.txt',
                'subnet_NativeTokenRemote.txt'
            ];

            for (const file of addressFiles) {
                const filePath = path.join('deployed_addresses', file);
                if (fs.existsSync(filePath)) {
                    const key = file.replace('.txt', '');
                    this.addresses[key] = fs.readFileSync(filePath, 'utf8').trim();
                } else {
                    throw new Error(`Missing deployment file: ${file}`);
                }
            }
        } catch (error) {
            console.error(chalk.red('Failed to load deployed addresses:'), error.message);
            console.log(chalk.yellow('Please run deployment first: npm run deploy'));
            process.exit(1);
        }
    }

    parseArgs() {
        this.options = {
            addCollateral: process.argv.includes('--add-collateral'),
            transfer: process.argv.includes('--transfer'),
            amount: this.getArgValue('--amount') || '1.0',
            collateral: this.getArgValue('--collateral') || '10.0'
        };

        // If no specific action, do both
        if (!this.options.addCollateral && !this.options.transfer) {
            this.options.addCollateral = true;
            this.options.transfer = true;
        }
    }

    getArgValue(arg) {
        const index = process.argv.indexOf(arg);
        return index !== -1 && process.argv[index + 1] ? process.argv[index + 1] : null;
    }

    async loadContractABI(contractName) {
        const abiPath = path.join('abi', `${contractName}.json`);
        if (fs.existsSync(abiPath)) {
            const artifact = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
            return artifact.abi || artifact; // Extract ABI from artifact
        }
        
        // Fallback: minimal ABI for testing
        if (contractName === 'ExampleERC20Decimals') {
            return [
                "function balanceOf(address) view returns (uint256)",
                "function approve(address, uint256) returns (bool)",
                "function transfer(address, uint256) returns (bool)",
                "function totalSupply() view returns (uint256)"
            ];
        }
        
        throw new Error(`Could not load ABI for ${contractName}`);
    }

    async checkBalances() {
        console.log(chalk.blue('\n💰 Checking current balances...'));
        
        try {
            // Check ERC20 balance on Fuji
            const erc20ABI = await this.loadContractABI('ExampleERC20Decimals');
            const erc20Token = new ethers.Contract(
                this.addresses.fuji_ExampleERC20Decimals,
                erc20ABI,
                this.providers.fuji
            );
            
            const fujiBalance = await erc20Token.balanceOf(this.config.deployer.address);
            console.log(chalk.green(`📊 Fuji ERC20 Balance: ${ethers.formatEther(fujiBalance)} EXMP`));
            
            // Check wrapped AVAX balance on Subnet
            const remoteABI = await this.loadContractABI('NativeTokenRemote');
            const nativeTokenRemote = new ethers.Contract(
                this.addresses.subnet_NativeTokenRemote,
                remoteABI,
                this.providers.subnet
            );
            
            const subnetBalance = await nativeTokenRemote.balanceOf(this.config.deployer.address);
            console.log(chalk.green(`📊 Subnet AVAX Balance: ${ethers.formatEther(subnetBalance)} AVAX`));
            
            return {
                fuji: fujiBalance,
                subnet: subnetBalance
            };
            
        } catch (error) {
            console.error(chalk.red('Failed to check balances:'), error.message);
            throw error;
        }
    }

    async checkRegistrationStatus() {
        console.log(chalk.blue('\n🔍 Verifying registration status...'));
        
        try {
            const homeABI = await this.loadContractABI('ERC20TokenHome');
            const erc20TokenHome = new ethers.Contract(
                this.addresses.fuji_ERC20TokenHome,
                homeABI,
                this.providers.fuji
            );
            
            // Test registration by attempting to simulate addCollateral call
            await erc20TokenHome.addCollateral.staticCall(
                this.config.subnet.blockchainId,
                this.addresses.subnet_NativeTokenRemote,
                ethers.parseEther("0.001") // Small test amount
            );
            
            console.log(chalk.green(`✅ Registration verified! Ready for transfers.`));
            return true;
            
        } catch (error) {
            if (error.message.includes('remote not registered')) {
                console.log(chalk.red('❌ Remote contract not registered yet'));
                console.log(chalk.yellow('Please run: npm run register'));
                return false;
            }
            throw error;
        }
    }

    async addCollateral(amount) {
        console.log(chalk.blue(`\n💰 Adding ${amount} EXMP collateral...`));
        
        const spinner = ora('Adding collateral to TokenHome').start();
        
        try {
            const homeABI = await this.loadContractABI('ERC20TokenHome');
            const erc20TokenHome = new ethers.Contract(
                this.addresses.fuji_ERC20TokenHome,
                homeABI,
                this.wallets.fuji
            );
            
            const collateralAmount = ethers.parseEther(amount);
            
            const tx = await erc20TokenHome.addCollateral(
                this.config.subnet.blockchainId,
                this.addresses.subnet_NativeTokenRemote,
                collateralAmount
            );
            
            const receipt = await tx.wait();
            
            spinner.succeed(`Collateral added! TX: ${chalk.green(tx.hash)}`);
            console.log(chalk.blue(`   Gas used: ${receipt.gasUsed.toString()}`));
            
            return receipt;
            
        } catch (error) {
            spinner.fail(`Failed to add collateral: ${error.message}`);
            throw error;
        }
    }

    async approveTokens(amount) {
        console.log(chalk.blue(`\n✅ Approving ${amount} EXMP for transfer...`));
        
        const spinner = ora('Approving ERC20 tokens').start();
        
        try {
            const erc20ABI = await this.loadContractABI('ExampleERC20Decimals');
            const erc20Token = new ethers.Contract(
                this.addresses.fuji_ExampleERC20Decimals,
                erc20ABI,
                this.wallets.fuji
            );
            
            const approveAmount = ethers.parseEther(amount);
            
            const tx = await erc20Token.approve(
                this.addresses.fuji_ERC20TokenHome,
                approveAmount
            );
            
            const receipt = await tx.wait();
            
            spinner.succeed(`Tokens approved! TX: ${chalk.green(tx.hash)}`);
            return receipt;
            
        } catch (error) {
            spinner.fail(`Failed to approve tokens: ${error.message}`);
            throw error;
        }
    }

    async executeTransfer(amount) {
        console.log(chalk.blue(`\n🔄 Executing cross-chain transfer of ${amount} EXMP → AVAX...`));
        
        const spinner = ora('Sending cross-chain transfer').start();
        
        try {
            const homeABI = await this.loadContractABI('ERC20TokenHome');
            const erc20TokenHome = new ethers.Contract(
                this.addresses.fuji_ERC20TokenHome,
                homeABI,
                this.wallets.fuji
            );
            
            const transferAmount = ethers.parseEther(amount);
            
            // SendTokensInput struct
            const sendInput = [
                this.config.subnet.blockchainId,      // destinationBlockchainID
                this.config.deployer.address,         // recipient
                transferAmount,                       // amount
                0,                                    // primaryFeeTokenAddress (none)
                0,                                    // primaryFee
                ethers.ZeroAddress,                   // secondaryFeeTokenAddress
                ethers.ZeroAddress                    // allowedRelayerRewardRecipient
            ];
            
            const tx = await erc20TokenHome.send(sendInput, transferAmount);
            const receipt = await tx.wait();
            
            spinner.succeed(`Transfer initiated! TX: ${chalk.green(tx.hash)}`);
            console.log(chalk.blue(`   Block: ${receipt.blockNumber}`));
            console.log(chalk.blue(`   Gas used: ${receipt.gasUsed.toString()}`));
            console.log(chalk.yellow('   ⏳ Waiting for ICM relayer to process...'));
            
            // Save transfer info
            const transferInfo = {
                timestamp: new Date().toISOString(),
                transactionHash: tx.hash,
                blockNumber: receipt.blockNumber,
                amount: amount,
                from: 'Fuji (ERC20)',
                to: 'Subnet (AVAX)',
                recipient: this.config.deployer.address
            };
            
            fs.writeFileSync(
                'deployed_addresses/transfer_tx.json',
                JSON.stringify(transferInfo, null, 2)
            );
            
            return receipt;
            
        } catch (error) {
            spinner.fail(`Transfer failed: ${error.message}`);
            throw error;
        }
    }

    async waitForTransfer(maxWaitTime = 300000) { // 5 minutes
        console.log(chalk.blue('\n⏱️  Waiting for transfer to complete...'));
        
        const initialBalances = await this.checkBalances();
        const startTime = Date.now();
        const checkInterval = 30000; // 30 seconds
        
        while (Date.now() - startTime < maxWaitTime) {
            await new Promise(resolve => setTimeout(resolve, checkInterval));
            
            const currentBalances = await this.checkBalances();
            
            // Check if subnet balance increased
            if (currentBalances.subnet > initialBalances.subnet) {
                console.log(chalk.green('\n✅ Transfer completed successfully!'));
                const increase = currentBalances.subnet - initialBalances.subnet;
                console.log(chalk.green(`📈 Received: ${ethers.formatEther(increase)} AVAX on subnet`));
                return true;
            }
            
            console.log(chalk.yellow(`⏳ Still waiting... (${Math.floor((Date.now() - startTime) / 1000)}s elapsed)`));
        }
        
        console.log(chalk.yellow('⚠️  Transfer monitoring timeout reached'));
        return false;
    }

    async showTestSummary() {
        console.log(chalk.blue('\n📋 TEST SUMMARY'));
        console.log(chalk.yellow('==============='));
        
        const finalBalances = await this.checkBalances();
        
        console.log(chalk.white('\n🏁 Final Balances:'));
        console.log(chalk.green(`   Fuji ERC20: ${ethers.formatEther(finalBalances.fuji)} EXMP`));
        console.log(chalk.green(`   Subnet AVAX: ${ethers.formatEther(finalBalances.subnet)} AVAX`));
        
        console.log(chalk.white('\n💡 What happened:'));
        console.log(chalk.gray('   • ERC20 tokens were locked on Fuji C-Chain'));
        console.log(chalk.gray('   • Equivalent AVAX tokens were minted on Subnet'));
        console.log(chalk.gray('   • Cross-chain message was delivered by ICM relayer'));
        console.log(chalk.gray('   • Bidirectional bridging is now possible'));
        
        if (fs.existsSync('deployed_addresses/transfer_tx.json')) {
            const transferInfo = JSON.parse(fs.readFileSync('deployed_addresses/transfer_tx.json', 'utf8'));
            console.log(chalk.white('\n🔗 Transfer Details:'));
            console.log(chalk.gray(`   TX Hash: ${transferInfo.transactionHash}`));
            console.log(chalk.gray(`   Amount: ${transferInfo.amount} tokens`));
            console.log(chalk.gray(`   Time: ${new Date(transferInfo.timestamp).toLocaleString()}`));
        }
    }

    async test() {
        console.log(chalk.bold.blue('🧪 Starting ICTT Testing Process\n'));
        console.log(chalk.yellow('==============================='));
        
        try {
            // Step 1: Check registration status
            const isRegistered = await this.checkRegistrationStatus();
            if (!isRegistered) {
                process.exit(1);
            }
            
            // Step 2: Check initial balances
            const initialBalances = await this.checkBalances();
            
            // Step 3: Add collateral if requested
            if (this.options.addCollateral) {
                await this.addCollateral(this.options.collateral);
            }
            
            // Step 4: Execute transfer if requested
            if (this.options.transfer) {
                // Approve tokens first
                await this.approveTokens(this.options.amount);
                
                // Execute transfer
                await this.executeTransfer(this.options.amount);
                
                // Wait for completion
                const completed = await this.waitForTransfer();
                
                if (!completed) {
                    console.log(chalk.yellow('\n💡 Transfer may still be processing'));
                    console.log(chalk.blue('Check balances again later or run: npm run monitor'));
                }
            }
            
            // Step 5: Show summary
            await this.showTestSummary();
            
            console.log(chalk.bold.green('\n🎉 ICTT Testing Complete!'));
            
        } catch (error) {
            console.error(chalk.red('\n❌ Testing failed:'), error.message);
            process.exit(1);
        }
    }
}

// Show usage if help requested
if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(chalk.blue('ICTT Testing Script Usage:'));
    console.log(chalk.white('\nCommands:'));
    console.log(chalk.gray('  npm run test                    # Run full test (collateral + transfer)'));
    console.log(chalk.gray('  npm run test -- --add-collateral # Only add collateral'));
    console.log(chalk.gray('  npm run test -- --transfer      # Only execute transfer'));
    console.log(chalk.white('\nOptions:'));
    console.log(chalk.gray('  --amount <value>    # Transfer amount (default: 1.0)'));
    console.log(chalk.gray('  --collateral <value> # Collateral amount (default: 10.0)'));
    console.log(chalk.white('\nExamples:'));
    console.log(chalk.gray('  npm run test -- --amount 2.5'));
    console.log(chalk.gray('  npm run test -- --transfer --amount 0.1'));
    process.exit(0);
}

// Main execution
if (require.main === module) {
    const tester = new ICTTTester();
    tester.test().catch(console.error);
}

module.exports = ICTTTester; 