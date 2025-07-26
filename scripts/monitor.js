#!/usr/bin/env node

/**
 * ICTT JavaScript Monitoring Script
 * 
 * This script monitors ICM relayer status and cross-chain message delivery:
 * 1. Track registration status
 * 2. Monitor cross-chain messages
 * 3. Check relayer activity
 * 4. Display real-time status
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
require('dotenv').config();

class ICTTMonitor {
    constructor() {
        this.loadConfig();
        this.setupProviders();
        this.loadDeployedAddresses();
    }

    loadConfig() {
        this.config = {
            fuji: {
                rpcUrl: process.env.FUJI_RPC_URL,
                blockchainId: process.env.FUJI_BLOCKCHAIN_ID,
                explorer: process.env.FUJI_EXPLORER || 'https://testnet.snowtrace.io'
            },
            subnet: {
                rpcUrl: process.env.SUBNET_RPC_URL,
                blockchainId: process.env.SUBNET_BLOCKCHAIN_ID,
                explorer: process.env.SUBNET_EXPLORER
            },
            deployer: {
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

    loadDeployedAddresses() {
        try {
            this.addresses = {};
            const addressFiles = [
                'fuji_TeleporterMessenger.txt',
                'fuji_ERC20TokenHome.txt',
                'fuji_ExampleERC20Decimals.txt',
                'subnet_TeleporterMessenger.txt',
                'subnet_NativeTokenRemote.txt'
            ];

            for (const file of addressFiles) {
                const filePath = path.join('deployed_addresses', file);
                if (fs.existsSync(filePath)) {
                    const key = file.replace('.txt', '');
                    this.addresses[key] = fs.readFileSync(filePath, 'utf8').trim();
                } else {
                    console.log(chalk.yellow(`⚠️  Missing: ${file}`));
                }
            }
        } catch (error) {
            console.error(chalk.red('Failed to load deployed addresses:'), error.message);
        }
    }

    async loadContractABI(contractName) {
        const abiPath = path.join('abi', `${contractName}.json`);
        if (fs.existsSync(abiPath)) {
            const artifact = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
            return artifact.abi || artifact; // Extract ABI from artifact
        }
        
        // Basic ABIs for monitoring
        const basicABIs = {
            TeleporterMessenger: [
                "function messageNonce() view returns (uint256)",
                "function blockchainID() view returns (bytes32)"
            ],
            ERC20TokenHome: [
                "function getCollateralNeeded(bytes32, address) view returns (uint256)"
            ],
            ExampleERC20Decimals: [
                "function balanceOf(address) view returns (uint256)"
            ],
            NativeTokenRemote: [
                "function balanceOf(address) view returns (uint256)"
            ]
        };
        
        return basicABIs[contractName] || [];
    }

    async checkRegistrationStatus() {
        console.log(chalk.blue('\n🔍 Checking Registration Status'));
        console.log(chalk.yellow('================================'));
        
        const spinner = ora('Checking if contracts are registered').start();
        
        try {
            const homeABI = await this.loadContractABI('ERC20TokenHome');
            const erc20TokenHome = new ethers.Contract(
                this.addresses.fuji_ERC20TokenHome,
                homeABI,
                this.providers.fuji
            );
            
            const collateralNeeded = await erc20TokenHome.getCollateralNeeded(
                this.config.subnet.blockchainId,
                this.addresses.subnet_NativeTokenRemote
            );
            
            spinner.succeed(chalk.green('✅ Registration Complete!'));
            console.log(chalk.green(`   Required collateral: ${ethers.formatEther(collateralNeeded)} EXMP`));
            return { isRegistered: true, collateralNeeded };
            
        } catch (error) {
            if (error.message.includes('remote not registered')) {
                spinner.warn(chalk.yellow('⏳ Registration Still Pending'));
                console.log(chalk.yellow('   Waiting for ICM relayer to process registration message...'));
                return { isRegistered: false, error: 'Not registered' };
            } else {
                spinner.fail(chalk.red('❌ Registration Check Failed'));
                console.log(chalk.red(`   Error: ${error.message}`));
                return { isRegistered: false, error: error.message };
            }
        }
    }

    async checkMessageNonces() {
        console.log(chalk.blue('\n📊 Checking Message Nonces'));
        console.log(chalk.yellow('==========================='));
        
        try {
            const messengerABI = await this.loadContractABI('TeleporterMessenger');
            
            // Check Fuji (usually receiver)
            const fujiMessenger = new ethers.Contract(
                this.addresses.fuji_TeleporterMessenger,
                messengerABI,
                this.providers.fuji
            );
            
            const fujiNonce = await fujiMessenger.messageNonce();
            console.log(chalk.green(`📤 Fuji messages sent: ${fujiNonce.toString()}`));
            
            // Check Subnet (usually sender for registration)
            const subnetMessenger = new ethers.Contract(
                this.addresses.subnet_TeleporterMessenger,
                messengerABI,
                this.providers.subnet
            );
            
            const subnetNonce = await subnetMessenger.messageNonce();
            console.log(chalk.green(`📤 Subnet messages sent: ${subnetNonce.toString()}`));
            
            return {
                fuji: parseInt(fujiNonce.toString()),
                subnet: parseInt(subnetNonce.toString())
            };
            
        } catch (error) {
            console.error(chalk.red('❌ Failed to check message nonces:'), error.message);
            return null;
        }
    }

    async checkBalances() {
        console.log(chalk.blue('\n💰 Checking Token Balances'));
        console.log(chalk.yellow('============================'));
        
        try {
            // ERC20 balance on Fuji
            const erc20ABI = await this.loadContractABI('ExampleERC20Decimals');
            const erc20Token = new ethers.Contract(
                this.addresses.fuji_ExampleERC20Decimals,
                erc20ABI,
                this.providers.fuji
            );
            
            const fujiBalance = await erc20Token.balanceOf(this.config.deployer.address);
            console.log(chalk.green(`🪙 Fuji ERC20 Balance: ${ethers.formatEther(fujiBalance)} EXMP`));
            
            // Native token balance on Subnet
            const remoteABI = await this.loadContractABI('NativeTokenRemote');
            const nativeTokenRemote = new ethers.Contract(
                this.addresses.subnet_NativeTokenRemote,
                remoteABI,
                this.providers.subnet
            );
            
            const subnetBalance = await nativeTokenRemote.balanceOf(this.config.deployer.address);
            console.log(chalk.green(`🏔️  Subnet AVAX Balance: ${ethers.formatEther(subnetBalance)} AVAX`));
            
            return {
                fuji: fujiBalance,
                subnet: subnetBalance
            };
            
        } catch (error) {
            console.error(chalk.red('❌ Failed to check balances:'), error.message);
            return null;
        }
    }

    async monitorRecentEvents(network, contractAddress, fromBlock = 'latest') {
        console.log(chalk.blue(`\n📡 Monitoring Recent Events (${network})`));
        console.log(chalk.yellow('====================================='));
        
        try {
            const provider = this.providers[network];
            const currentBlock = await provider.getBlockNumber();
            const searchFromBlock = fromBlock === 'latest' ? Math.max(currentBlock - 100, 0) : fromBlock;
            
            console.log(chalk.gray(`Searching from block ${searchFromBlock} to ${currentBlock}`));
            
            const logs = await provider.getLogs({
                address: contractAddress,
                fromBlock: searchFromBlock,
                toBlock: 'latest'
            });
            
            if (logs.length > 0) {
                console.log(chalk.green(`✅ Found ${logs.length} events in recent blocks`));
                logs.slice(-3).forEach((log, index) => {
                    console.log(chalk.gray(`   Event ${index + 1}: Block ${log.blockNumber}, TX ${log.transactionHash.slice(0, 10)}...`));
                });
            } else {
                console.log(chalk.yellow(`⚠️  No recent events found`));
            }
            
            return logs;
            
        } catch (error) {
            console.error(chalk.red(`❌ Failed to monitor events on ${network}:`), error.message);
            return [];
        }
    }

    async checkNetworkStatus() {
        console.log(chalk.blue('\n🌐 Network Status'));
        console.log(chalk.yellow('=================='));
        
        try {
            // Check Fuji
            const fujiBlock = await this.providers.fuji.getBlockNumber();
            console.log(chalk.green(`📈 Fuji C-Chain: Block ${fujiBlock}`));
            
            // Check Subnet
            const subnetBlock = await this.providers.subnet.getBlockNumber();
            console.log(chalk.green(`📈 Subnet: Block ${subnetBlock}`));
            
            return { fuji: fujiBlock, subnet: subnetBlock };
            
        } catch (error) {
            console.error(chalk.red('❌ Failed to check network status:'), error.message);
            return null;
        }
    }

    async loadTransactionHistory() {
        const historyFiles = [
            'registration_tx.json',
            'transfer_tx.json'
        ];
        
        const history = {};
        
        for (const file of historyFiles) {
            const filePath = path.join('deployed_addresses', file);
            if (fs.existsSync(filePath)) {
                try {
                    history[file.replace('.json', '')] = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                } catch (error) {
                    console.log(chalk.yellow(`⚠️  Could not load ${file}`));
                }
            }
        }
        
        return history;
    }

    async displayTransactionHistory() {
        console.log(chalk.blue('\n📋 Transaction History'));
        console.log(chalk.yellow('======================='));
        
        const history = await this.loadTransactionHistory();
        
        if (history.registration_tx) {
            const reg = history.registration_tx;
            console.log(chalk.white('🔗 Registration Transaction:'));
            console.log(chalk.gray(`   Hash: ${reg.transactionHash}`));
            console.log(chalk.gray(`   Block: ${reg.blockNumber}`));
            console.log(chalk.gray(`   Time: ${new Date(reg.timestamp).toLocaleString()}`));
            
            if (this.config.subnet.explorer) {
                console.log(chalk.blue(`   🔍 View: ${this.config.subnet.explorer}/tx/${reg.transactionHash}`));
            }
        }
        
        if (history.transfer_tx) {
            const transfer = history.transfer_tx;
            console.log(chalk.white('\n💸 Latest Transfer:'));
            console.log(chalk.gray(`   Hash: ${transfer.transactionHash}`));
            console.log(chalk.gray(`   Amount: ${transfer.amount} tokens`));
            console.log(chalk.gray(`   From: ${transfer.from} → ${transfer.to}`));
            console.log(chalk.gray(`   Time: ${new Date(transfer.timestamp).toLocaleString()}`));
            
            console.log(chalk.blue(`   🔍 View: ${this.config.fuji.explorer}/tx/${transfer.transactionHash}`));
        }
        
        if (Object.keys(history).length === 0) {
            console.log(chalk.gray('   No transaction history found'));
        }
    }

    async showNextSteps(registrationStatus) {
        console.log(chalk.blue('\n🚀 Next Steps'));
        console.log(chalk.yellow('=============='));
        
        if (!registrationStatus.isRegistered) {
            console.log(chalk.white('1. ⏳ Wait for registration to complete'));
            console.log(chalk.gray('   • ICM relayer will process the message automatically'));
            console.log(chalk.gray('   • Expected time: 1-5 minutes'));
            console.log(chalk.gray('   • Re-run this monitor to check status'));
        } else {
            console.log(chalk.white('1. 💰 Add collateral (if not done):'));
            console.log(chalk.gray('   npm run test -- --add-collateral'));
            
            console.log(chalk.white('\n2. 🔄 Execute test transfer:'));
            console.log(chalk.gray('   npm run test -- --transfer --amount 1.0'));
            
            console.log(chalk.white('\n3. 📊 Continue monitoring:'));
            console.log(chalk.gray('   npm run monitor'));
        }
        
        console.log(chalk.white('\n📚 Documentation:'));
        console.log(chalk.gray('   • ICTT_COMPLETE_GUIDE.md'));
        console.log(chalk.gray('   • QUICK_REFERENCE.md'));
    }

    async runContinuousMonitoring() {
        console.log(chalk.blue('\n🔄 Starting Continuous Monitoring...'));
        console.log(chalk.yellow('Press Ctrl+C to stop'));
        
        const interval = 30000; // 30 seconds
        let iteration = 1;
        
        const monitor = async () => {
            console.log(chalk.magenta(`\n--- Monitoring Iteration ${iteration} ---`));
            
            await this.checkRegistrationStatus();
            await this.checkMessageNonces();
            await this.checkBalances();
            
            iteration++;
            setTimeout(monitor, interval);
        };
        
        await monitor();
    }

    async monitor() {
        console.log(chalk.bold.blue('📡 ICTT Monitoring Dashboard\n'));
        console.log(chalk.yellow('============================'));
        
        // Check if continuous monitoring requested
        if (process.argv.includes('--continuous') || process.argv.includes('-c')) {
            await this.runContinuousMonitoring();
            return;
        }
        
        try {
            // Step 1: Check network status
            await this.checkNetworkStatus();
            
            // Step 2: Check registration status
            const registrationStatus = await this.checkRegistrationStatus();
            
            // Step 3: Monitor message nonces
            await this.checkMessageNonces();
            
            // Step 4: Check token balances
            await this.checkBalances();
            
            // Step 5: Monitor recent events
            if (this.addresses.fuji_TeleporterMessenger) {
                await this.monitorRecentEvents('fuji', this.addresses.fuji_TeleporterMessenger);
            }
            
            if (this.addresses.subnet_TeleporterMessenger) {
                await this.monitorRecentEvents('subnet', this.addresses.subnet_TeleporterMessenger);
            }
            
            // Step 6: Show transaction history
            await this.displayTransactionHistory();
            
            // Step 7: Show next steps
            await this.showNextSteps(registrationStatus);
            
            console.log(chalk.bold.green('\n✅ Monitoring Complete!'));
            console.log(chalk.blue('Run with --continuous for real-time monitoring'));
            
        } catch (error) {
            console.error(chalk.red('\n❌ Monitoring failed:'), error.message);
            process.exit(1);
        }
    }
}

// Show usage if help requested
if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log(chalk.blue('ICTT Monitoring Script Usage:'));
    console.log(chalk.white('\nCommands:'));
    console.log(chalk.gray('  npm run monitor              # Run single monitoring check'));
    console.log(chalk.gray('  npm run monitor -- --continuous # Continuous monitoring (30s intervals)'));
    console.log(chalk.gray('  npm run monitor -- -c        # Short form of --continuous'));
    console.log(chalk.white('\nWhat it monitors:'));
    console.log(chalk.gray('  • Registration status'));
    console.log(chalk.gray('  • Cross-chain message nonces'));
    console.log(chalk.gray('  • Token balances'));
    console.log(chalk.gray('  • Recent blockchain events'));
    console.log(chalk.gray('  • Transaction history'));
    process.exit(0);
}

// Main execution
if (require.main === module) {
    const monitor = new ICTTMonitor();
    monitor.monitor().catch(console.error);
}

module.exports = ICTTMonitor; 