#!/usr/bin/env node

/**
 * Manual One-by-One Chain Registration Script
 * 
 * This script performs manual registration of chains with each other:
 * 1. Register NativeTokenRemote (Subnet) with ERC20TokenHome (Fuji) 
 * 2. Monitor cross-chain message processing
 * 3. Add collateral when registration completes
 * 4. Verify complete setup
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
require('dotenv').config();

class ChainRegistrar {
    constructor() {
        this.loadConfig();
        this.setupProviders();
        this.setupWallets();
        this.loadDeployedAddresses();
    }

    loadConfig() {
        const requiredEnvVars = [
            'FUJI_RPC_URL',
            'SUBNET_RPC_URL', 
            'FUJI_BLOCKCHAIN_ID',
            'SUBNET_BLOCKCHAIN_ID',
            'DEPLOYER_PRIVATE_KEY'
        ];

        for (const envVar of requiredEnvVars) {
            if (!process.env[envVar]) {
                throw new Error(`Missing required environment variable: ${envVar}`);
            }
        }

        this.config = {
            fuji: {
                rpcUrl: process.env.FUJI_RPC_URL,
                blockchainId: process.env.FUJI_BLOCKCHAIN_ID
            },
            subnet: {
                rpcUrl: process.env.SUBNET_RPC_URL,
                blockchainId: process.env.SUBNET_BLOCKCHAIN_ID
            }
        };
    }

    setupProviders() {
        this.providers = {
            fuji: new ethers.providers.JsonRpcProvider(this.config.fuji.rpcUrl),
            subnet: new ethers.providers.JsonRpcProvider(this.config.subnet.rpcUrl)
        };
    }

    setupWallets() {
        this.wallets = {
            fuji: new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, this.providers.fuji),
            subnet: new ethers.Wallet(process.env.DEPLOYER_PRIVATE_KEY, this.providers.subnet)
        };
    }

    loadDeployedAddresses() {
        this.deployedAddresses = {};
        
        const addressFiles = {
            fuji_ERC20TokenHome: 'deployed_addresses/fuji_ERC20TokenHome.txt',
            subnet_NativeTokenRemote: 'deployed_addresses/subnet_NativeTokenRemote.txt'
        };

        for (const [key, filePath] of Object.entries(addressFiles)) {
            if (fs.existsSync(filePath)) {
                const address = fs.readFileSync(filePath, 'utf8').trim();
                this.deployedAddresses[key] = address;
                console.log(chalk.blue(`📋 Loaded ${key}: ${address}`));
            } else {
                throw new Error(`Required address file not found: ${filePath}`);
            }
        }
    }

    loadABI(contractName) {
        const abiPath = path.join(__dirname, '..', 'abi', `${contractName}.json`);
        if (!fs.existsSync(abiPath)) {
            throw new Error(`ABI file not found: ${abiPath}`);
        }
        return JSON.parse(fs.readFileSync(abiPath, 'utf8'));
    }

    async registerSubnetWithFuji() {
        const spinner = ora('Registering NativeTokenRemote (Subnet) with ERC20TokenHome (Fuji)...').start();
        
        try {
            // Load contract instance
            const nativeTokenRemoteAddress = this.deployedAddresses.subnet_NativeTokenRemote;
            const nativeTokenRemoteAbi = this.loadABI('NativeTokenRemote');
            const nativeTokenRemote = new ethers.Contract(
                nativeTokenRemoteAddress,
                nativeTokenRemoteAbi,
                this.wallets.subnet
            );

            // Send registration transaction
            const feeInfo = {
                feeTokenAddress: ethers.constants.AddressZero,
                amount: 0
            };

            const tx = await nativeTokenRemote.registerWithHome(feeInfo);
            spinner.text = `Registration transaction sent: ${tx.hash}`;
            
            const receipt = await tx.wait();
            
            // Save registration details
            this.registrationTx = {
                hash: tx.hash,
                blockNumber: receipt.blockNumber,
                timestamp: new Date().toISOString(),
                gasUsed: receipt.gasUsed.toString()
            };

            // Save to file for monitoring
            fs.writeFileSync(
                'deployed_addresses/registration_status.json', 
                JSON.stringify(this.registrationTx, null, 2)
            );

            spinner.succeed(`Registration transaction confirmed: ${tx.hash}`);
            console.log(chalk.blue(`📤 Cross-chain message sent from Subnet to Fuji`));
            console.log(chalk.blue(`📋 Block Number: ${receipt.blockNumber}`));
            console.log(chalk.blue(`⛽ Gas Used: ${receipt.gasUsed.toString()}`));
            
            return tx;
            
        } catch (error) {
            spinner.fail('Registration transaction failed');
            throw error;
        }
    }

    async monitorRegistrationStatus() {
        console.log(chalk.yellow('\n⏳ Monitoring Registration Status...'));
        console.log(chalk.gray('Cross-chain messages typically take 1-5 minutes to process'));
        console.log(chalk.gray('This depends on ICM relayer processing and network conditions'));
        
        const maxAttempts = 30; // 30 attempts × 10 seconds = 5 minutes
        let attempts = 0;
        
        while (attempts < maxAttempts) {
            attempts++;
            
            try {
                const isRegistered = await this.checkRegistrationStatus();
                
                if (isRegistered) {
                    console.log(chalk.green('\n✅ Registration confirmed on Fuji!'));
                    console.log(chalk.green('🎉 Cross-chain registration successful!'));
                    return true;
                }
                
                process.stdout.write(chalk.gray(`.`));
                await this.sleep(10000); // Wait 10 seconds
                
            } catch (error) {
                // Still pending - this is expected
                process.stdout.write(chalk.gray(`.`));
                await this.sleep(10000);
            }
        }
        
        console.log(chalk.yellow('\n⚠️  Registration timeout reached (5 minutes)'));
        console.log(chalk.blue('💡 This is normal for cross-chain operations'));
        console.log(chalk.blue('📋 The registration message was sent successfully'));
        console.log(chalk.blue('🔄 You can check status later or wait for relayer processing'));
        return false;
    }

    async checkRegistrationStatus() {
        const erc20TokenHomeAddress = this.deployedAddresses.fuji_ERC20TokenHome;
        const nativeTokenRemoteAddress = this.deployedAddresses.subnet_NativeTokenRemote;
        
        const erc20TokenHomeAbi = this.loadABI('ERC20TokenHome');
        const erc20TokenHome = new ethers.Contract(
            erc20TokenHomeAddress,
            erc20TokenHomeAbi,
            this.providers.fuji
        );

        try {
            const result = await erc20TokenHome.getRegisteredRemote(
                this.config.subnet.blockchainId,
                nativeTokenRemoteAddress
            );
            
            // If we get here without reverting, registration is complete
            console.log(chalk.green(`📋 Registration details: ${JSON.stringify(result)}`));
            return true;
        } catch (error) {
            // Reversion means still not registered
            return false;
        }
    }

    async addCollateralIfReady() {
        console.log(chalk.yellow('\n💰 Checking Collateral Requirements...'));
        
        try {
            const isRegistered = await this.checkRegistrationStatus();
            
            if (!isRegistered) {
                console.log(chalk.blue('📋 Registration still pending - skipping collateral for now'));
                console.log(chalk.gray('💡 You can add collateral later using:'));
                console.log(chalk.gray('   cast send <ERC20TokenHome> "addCollateral(bytes32,address)" <SUBNET_ID> <REMOTE_ADDRESS> --value 2ether'));
                return false;
            }

            // Registration is complete, add collateral
            const spinner = ora('Adding collateral to ERC20TokenHome...').start();
            
            const erc20TokenHomeAddress = this.deployedAddresses.fuji_ERC20TokenHome;
            const nativeTokenRemoteAddress = this.deployedAddresses.subnet_NativeTokenRemote;
            
            const erc20TokenHomeAbi = this.loadABI('ERC20TokenHome');
            const erc20TokenHome = new ethers.Contract(
                erc20TokenHomeAddress,
                erc20TokenHomeAbi,
                this.wallets.fuji
            );

            const collateralAmount = ethers.utils.parseEther('2.0'); // 2 ETH
            
            const tx = await erc20TokenHome.addCollateral(
                this.config.subnet.blockchainId,
                nativeTokenRemoteAddress,
                { value: collateralAmount }
            );

            const receipt = await tx.wait();
            
            spinner.succeed(`Collateral added successfully: ${tx.hash}`);
            console.log(chalk.green(`💰 Added ${ethers.utils.formatEther(collateralAmount)} ETH collateral`));
            console.log(chalk.blue(`⛽ Gas Used: ${receipt.gasUsed.toString()}`));
            
            return true;
            
        } catch (error) {
            console.log(chalk.yellow(`⚠️  Could not add collateral: ${error.message}`));
            console.log(chalk.blue('💡 This is normal if registration is still processing'));
            return false;
        }
    }

    async verifyRegistrationComplete() {
        console.log(chalk.yellow('\n🔍 Final Registration Verification...'));
        
        const checks = [
            { 
                name: 'Registration Status', 
                fn: async () => {
                    const isRegistered = await this.checkRegistrationStatus();
                    return isRegistered;
                }
            },
            { 
                name: 'Fuji Contract Code', 
                fn: async () => {
                    const code = await this.providers.fuji.getCode(this.deployedAddresses.fuji_ERC20TokenHome);
                    return code !== '0x';
                }
            },
            { 
                name: 'Subnet Contract Code', 
                fn: async () => {
                    const code = await this.providers.subnet.getCode(this.deployedAddresses.subnet_NativeTokenRemote);
                    return code !== '0x';
                }
            },
        ];

        let allPassed = true;
        
        for (const check of checks) {
            try {
                const result = await check.fn();
                const status = result ? chalk.green('✅') : chalk.red('❌');
                console.log(`${status} ${check.name}`);
                if (!result) allPassed = false;
            } catch (error) {
                console.log(`${chalk.yellow('⏳')} ${check.name}: Pending (${error.message.substring(0, 50)}...)`);
                allPassed = false;
            }
        }
        
        return allPassed;
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    async performRegistration() {
        console.log(chalk.bold.blue('🔗 Manual One-by-One Chain Registration\n'));
        console.log(chalk.yellow('======================================='));
        console.log(chalk.blue('This script will:'));
        console.log(chalk.white('1. Register NativeTokenRemote (Subnet) with ERC20TokenHome (Fuji)'));
        console.log(chalk.white('2. Monitor cross-chain message processing (up to 5 minutes)'));
        console.log(chalk.white('3. Add collateral when registration completes'));
        console.log(chalk.white('4. Verify complete setup\n'));
        
        try {
            // Step 1: Register Subnet with Fuji
            console.log(chalk.bold.yellow('🔄 Step 1: Cross-Chain Registration'));
            const registrationTx = await this.registerSubnetWithFuji();
            
            // Step 2: Monitor registration status
            console.log(chalk.bold.yellow('\n🔄 Step 2: Monitoring Registration'));
            const registrationComplete = await this.monitorRegistrationStatus();
            
            // Step 3: Add collateral if registration is complete
            console.log(chalk.bold.yellow('\n🔄 Step 3: Adding Collateral'));
            const collateralAdded = await this.addCollateralIfReady();
            
            // Step 4: Verify complete setup
            console.log(chalk.bold.yellow('\n🔄 Step 4: Final Verification'));
            const allVerified = await this.verifyRegistrationComplete();
            
            // Final status
            console.log(chalk.bold.green('\n🎉 Registration Process Complete!'));
            console.log(chalk.yellow('====================================='));
            
            if (registrationComplete && collateralAdded && allVerified) {
                console.log(chalk.green('✅ All steps completed successfully!'));
                console.log(chalk.blue('📋 The ICTT system is ready for cross-chain transfers'));
            } else {
                console.log(chalk.yellow('⏳ Some steps are still pending:'));
                if (!registrationComplete) console.log(chalk.gray('  • Registration still processing'));
                if (!collateralAdded) console.log(chalk.gray('  • Collateral not yet added'));
                if (!allVerified) console.log(chalk.gray('  • Some verifications pending'));
                
                console.log(chalk.blue('\n💡 This is normal for cross-chain operations'));
                console.log(chalk.blue('🔄 Re-run this script in a few minutes to check status'));
            }
            
            console.log(chalk.blue('\n📋 Next Steps:'));
            console.log(chalk.white('1. Ensure ICM relayer is running'));
            console.log(chalk.white('2. Wait for cross-chain processing if needed'));
            console.log(chalk.white('3. Test token transfers when ready'));
            
        } catch (error) {
            console.error(chalk.red('\n❌ Registration failed:'), error.message);
            console.log(chalk.yellow('\n💡 Troubleshooting:'));
            console.log(chalk.white('1. Check that all contracts are deployed'));
            console.log(chalk.white('2. Verify environment variables are set'));
            console.log(chalk.white('3. Ensure you have enough gas on both networks'));
            console.log(chalk.white('4. Check that ICM relayer is configured correctly'));
            process.exit(1);
        }
    }
}

// Main execution
if (require.main === module) {
    const registrar = new ChainRegistrar();
    registrar.performRegistration().catch(console.error);
}

module.exports = ChainRegistrar; 