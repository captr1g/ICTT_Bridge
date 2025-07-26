#!/usr/bin/env node

/**
 * ICTT JavaScript Registration Script
 * 
 * This script handles the registration of contracts with each other:
 * 1. Register NativeTokenRemote with ERC20TokenHome (cross-chain message)
 * 2. Monitor registration status
 * 3. Verify all registrations are complete
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
require('dotenv').config();

class ICTTRegistrar {
    constructor() {
        this.loadConfig();
        this.setupProviders();
        this.setupWallets();
        this.loadDeployedAddresses();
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
            // Load addresses from deployment files
            this.addresses = {};
            const addressFiles = [
                'fuji_TeleporterRegistry.txt',
                'fuji_TeleporterMessenger.txt', 
                'fuji_ERC20TokenHome.txt',
                'fuji_ExampleERC20Decimals.txt',
                'subnet_TeleporterRegistry.txt',
                'subnet_TeleporterMessenger.txt',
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

    async loadContractABI(contractName) {
        const abiPath = path.join('abi', `${contractName}.json`);
        if (fs.existsSync(abiPath)) {
            const artifact = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
            return artifact.abi || artifact; // Extract ABI from artifact
        }
        
        // Fallback: load from Foundry artifacts
        const foundryPaths = [
            `out/contracts/teleporter/TeleporterMessenger.sol/TeleporterMessenger.json`,
            `out/contracts/teleporter/registry/TeleporterRegistry.sol/TeleporterRegistry.json`,
            `out/contracts/ictt/TokenHome/ERC20TokenHome.sol/ERC20TokenHome.json`,
            `out/contracts/ictt/TokenRemote/NativeTokenRemote.sol/NativeTokenRemote.json`
        ];
        
        for (const foundryPath of foundryPaths) {
            if (fs.existsSync(foundryPath) && foundryPath.includes(contractName)) {
                const artifact = JSON.parse(fs.readFileSync(foundryPath, 'utf8'));
                return artifact.abi;
            }
        }
        
        throw new Error(`Could not load ABI for ${contractName}`);
    }

    async verifyTeleporterRegistrations() {
        console.log(chalk.blue('\n🔍 Verifying TeleporterMessenger registrations...'));
        
        const checks = [
            {
                name: 'Fuji TeleporterMessenger in Registry',
                network: 'fuji',
                registryAddress: this.addresses.fuji_TeleporterRegistry,
                expectedAddress: this.addresses.fuji_TeleporterMessenger
            },
            {
                name: 'Subnet TeleporterMessenger in Registry',
                network: 'subnet', 
                registryAddress: this.addresses.subnet_TeleporterRegistry,
                expectedAddress: this.addresses.subnet_TeleporterMessenger
            }
        ];

        for (const check of checks) {
            try {
                const registryABI = await this.loadContractABI('TeleporterRegistry');
                const registry = new ethers.Contract(
                    check.registryAddress,
                    registryABI,
                    this.providers[check.network]
                );
                
                const registeredAddress = await registry.getAddressFromVersion(1);
                const isCorrect = registeredAddress.toLowerCase() === check.expectedAddress.toLowerCase();
                
                console.log(isCorrect 
                    ? chalk.green(`✅ ${check.name}: ${registeredAddress}`)
                    : chalk.red(`❌ ${check.name}: Expected ${check.expectedAddress}, got ${registeredAddress}`)
                );
            } catch (error) {
                console.log(chalk.red(`❌ ${check.name}: ${error.message}`));
            }
        }
    }

    async verifyBlockchainIDs() {
        console.log(chalk.blue('\n🌐 Verifying blockchain IDs...'));
        
        const checks = [
            {
                name: 'Fuji TeleporterMessenger blockchain ID',
                network: 'fuji',
                address: this.addresses.fuji_TeleporterMessenger,
                expectedId: this.config.fuji.blockchainId
            },
            {
                name: 'Subnet TeleporterMessenger blockchain ID',
                network: 'subnet',
                address: this.addresses.subnet_TeleporterMessenger,
                expectedId: this.config.subnet.blockchainId
            }
        ];

        for (const check of checks) {
            try {
                const messengerABI = await this.loadContractABI('TeleporterMessenger');
                const messenger = new ethers.Contract(
                    check.address,
                    messengerABI,
                    this.providers[check.network]
                );
                
                const blockchainId = await messenger.blockchainID();
                const isCorrect = blockchainId.toLowerCase() === check.expectedId.toLowerCase();
                
                console.log(isCorrect
                    ? chalk.green(`✅ ${check.name}: ${blockchainId}`)
                    : chalk.red(`❌ ${check.name}: Expected ${check.expectedId}, got ${blockchainId}`)
                );
            } catch (error) {
                console.log(chalk.red(`❌ ${check.name}: ${error.message}`));
            }
        }
    }

    async registerRemoteWithHome() {
        console.log(chalk.blue('\n🔄 Registering NativeTokenRemote with ERC20TokenHome...'));
        
        const spinner = ora('Sending registration message from NativeTokenRemote').start();
        
        try {
            const remoteABI = await this.loadContractABI('NativeTokenRemote');
            const nativeTokenRemote = new ethers.Contract(
                this.addresses.subnet_NativeTokenRemote,
                remoteABI,
                this.wallets.subnet
            );
            
            // TeleporterFeeInfo struct: (address feeTokenAddress, uint256 amount)
            const feeInfo = [
                ethers.ZeroAddress, // No fee token
                0                   // No fee amount
            ];
            
            const tx = await nativeTokenRemote.registerWithHome(feeInfo);
            const receipt = await tx.wait();
            
            spinner.succeed(`Registration message sent! TX: ${chalk.green(tx.hash)}`);
            console.log(chalk.blue(`   Block: ${receipt.blockNumber}`));
            console.log(chalk.blue(`   Gas used: ${receipt.gasUsed.toString()}`));
            
            // Save transaction info
            const registrationInfo = {
                timestamp: new Date().toISOString(),
                transactionHash: tx.hash,
                blockNumber: receipt.blockNumber,
                gasUsed: receipt.gasUsed.toString(),
                from: this.addresses.subnet_NativeTokenRemote,
                to: this.addresses.fuji_ERC20TokenHome,
                network: 'subnet'
            };
            
            fs.writeFileSync(
                'deployed_addresses/registration_tx.json', 
                JSON.stringify(registrationInfo, null, 2)
            );
            
            return registrationInfo;
            
        } catch (error) {
            spinner.fail(`Registration failed: ${error.message}`);
            throw error;
        }
    }

    async checkRegistrationStatus() {
        console.log(chalk.blue('\n⏳ Checking registration status...'));
        
        const spinner = ora('Checking if registration completed').start();
        
        try {
            const homeABI = await this.loadContractABI('ERC20TokenHome');
            const erc20TokenHome = new ethers.Contract(
                this.addresses.fuji_ERC20TokenHome,
                homeABI,
                this.providers.fuji
            );
            
            // Try addCollateral - this will work if registration is complete
            await erc20TokenHome.addCollateral.staticCall(
                this.config.subnet.blockchainId,
                this.addresses.subnet_NativeTokenRemote,
                ethers.parseEther("0.001") // Small test amount
            );
            
            spinner.succeed(`Registration complete! Ready for transfers.`);
            return true;
            
        } catch (error) {
            if (error.message.includes('remote not registered')) {
                spinner.warn('Registration still pending - waiting for ICM relayer...');
                return false;
            } else {
                spinner.fail(`Registration check failed: ${error.message}`);
                throw error;
            }
        }
    }

    async monitorMessageNonces() {
        console.log(chalk.blue('\n📊 Checking message nonces...'));
        
        try {
            const messengerABI = await this.loadContractABI('TeleporterMessenger');
            
            // Check subnet messenger (sender)
            const subnetMessenger = new ethers.Contract(
                this.addresses.subnet_TeleporterMessenger,
                messengerABI,
                this.providers.subnet
            );
            
            const subnetNonce = await subnetMessenger.messageNonce();
            console.log(chalk.green(`📤 Subnet messages sent: ${subnetNonce.toString()}`));
            
            // Check fuji messenger (receiver)
            const fujiMessenger = new ethers.Contract(
                this.addresses.fuji_TeleporterMessenger,
                messengerABI,
                this.providers.fuji
            );
            
            const fujiNonce = await fujiMessenger.messageNonce();
            console.log(chalk.green(`📥 Fuji messages sent: ${fujiNonce.toString()}`));
            
            return {
                subnet: parseInt(subnetNonce.toString()),
                fuji: parseInt(fujiNonce.toString())
            };
            
        } catch (error) {
            console.error(chalk.red('Failed to check message nonces:'), error.message);
            return null;
        }
    }

    async waitForRegistration(maxWaitTime = 300000) { // 5 minutes default
        console.log(chalk.blue('\n⏱️  Waiting for registration to complete...'));
        
        const startTime = Date.now();
        const checkInterval = 30000; // 30 seconds
        
        while (Date.now() - startTime < maxWaitTime) {
            const isComplete = await this.checkRegistrationStatus();
            if (isComplete) {
                return true;
            }
            
            console.log(chalk.yellow(`Waiting ${checkInterval/1000}s before next check...`));
            await new Promise(resolve => setTimeout(resolve, checkInterval));
        }
        
        console.log(chalk.yellow('⚠️  Registration did not complete within timeout period'));
        return false;
    }

    async showNextSteps() {
        console.log(chalk.blue('\n🚀 NEXT STEPS:'));
        console.log(chalk.yellow('============='));
        console.log(chalk.white('1. 💰 Add collateral to enable transfers:'));
        console.log(chalk.gray('   npm run test -- --add-collateral'));
        console.log(chalk.white('\n2. 🔄 Execute a test transfer:'));
        console.log(chalk.gray('   npm run test -- --transfer'));
        console.log(chalk.white('\n3. 📊 Monitor cross-chain activity:'));
        console.log(chalk.gray('   npm run monitor'));
    }

    async register() {
        console.log(chalk.bold.blue('🔗 Starting ICTT Registration Process\n'));
        console.log(chalk.yellow('===================================='));
        
        try {
            // Step 1: Verify prerequisite registrations
            await this.verifyTeleporterRegistrations();
            await this.verifyBlockchainIDs();
            
            // Step 2: Check if already registered
            const isAlreadyRegistered = await this.checkRegistrationStatus();
            if (isAlreadyRegistered) {
                console.log(chalk.green('\n✅ ICTT contracts are already registered!'));
                await this.showNextSteps();
                return;
            }
            
            // Step 3: Send registration message
            const registrationInfo = await this.registerRemoteWithHome();
            
            // Step 4: Monitor message nonces
            await this.monitorMessageNonces();
            
            // Step 5: Wait for registration to complete
            console.log(chalk.blue('\n⏳ ICM relayer will process the registration message...'));
            console.log(chalk.yellow('Expected processing time: 1-5 minutes'));
            
            const completed = await this.waitForRegistration();
            
            if (completed) {
                console.log(chalk.bold.green('\n🎉 ICTT Registration Complete!'));
                await this.showNextSteps();
            } else {
                console.log(chalk.yellow('\n⏰ Registration is still processing...'));
                console.log(chalk.blue('Run this script again or use: npm run monitor'));
            }
            
        } catch (error) {
            console.error(chalk.red('\n❌ Registration failed:'), error.message);
            process.exit(1);
        }
    }
}

// Main execution
if (require.main === module) {
    const registrar = new ICTTRegistrar();
    registrar.register().catch(console.error);
}

module.exports = ICTTRegistrar; 