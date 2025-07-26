#!/usr/bin/env node

/**
 * ICTT JavaScript Deployment Script
 * 
 * This script deploys the complete ICTT infrastructure:
 * 1. TeleporterRegistry (both chains)
 * 2. TeleporterMessenger (both chains) 
 * 3. ERC20 Token (Fuji C-Chain)
 * 4. ERC20TokenHome (Fuji C-Chain)
 * 5. NativeTokenRemote (Subnet)
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const ora = require('ora');
require('dotenv').config();

class ICTTDeployer {
    constructor() {
        this.loadConfig();
        this.setupProviders();
        this.setupWallets();
        this.deployedAddresses = {};
        this.ensureDirectories();
    }

    loadConfig() {
        const requiredEnvVars = [
            'FUJI_RPC_URL',
            'SUBNET_RPC_URL', 
            'FUJI_BLOCKCHAIN_ID',
            'SUBNET_BLOCKCHAIN_ID',
            'DEPLOYER_PRIVATE_KEY',
            'TOKEN_DECIMALS',
            'MIN_TELEPORTER_VERSION'
        ];

        for (const envVar of requiredEnvVars) {
            if (!process.env[envVar]) {
                throw new Error(`Missing required environment variable: ${envVar}`);
            }
        }

        this.config = {
            fuji: {
                rpcUrl: process.env.FUJI_RPC_URL,
                chainId: parseInt(process.env.FUJI_CHAIN_ID),
                blockchainId: process.env.FUJI_BLOCKCHAIN_ID
            },
            subnet: {
                rpcUrl: process.env.SUBNET_RPC_URL,
                chainId: parseInt(process.env.SUBNET_CHAIN_ID),
                blockchainId: process.env.SUBNET_BLOCKCHAIN_ID
            },
            deployer: {
                privateKey: process.env.DEPLOYER_PRIVATE_KEY,
                address: process.env.DEPLOYER_ADDRESS
            },
            token: {
                decimals: parseInt(process.env.TOKEN_DECIMALS),
                name: process.env.TOKEN_NAME || "Test Token",
                symbol: process.env.TOKEN_SYMBOL || "TEST"
            },
            teleporter: {
                minVersion: parseInt(process.env.MIN_TELEPORTER_VERSION),
                version: parseInt(process.env.TELEPORTER_VERSION || "1")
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

    ensureDirectories() {
        const dirs = ['deployed_addresses', 'abi'];
        dirs.forEach(dir => {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        });
    }

    async loadContractArtifact(contractPath) {
        // First try to load from Foundry out directory
        const foundryPath = `out/${contractPath}.sol/${path.basename(contractPath)}.json`;
        if (fs.existsSync(foundryPath)) {
            const artifact = JSON.parse(fs.readFileSync(foundryPath, 'utf8'));
            return {
                abi: artifact.abi,
                bytecode: artifact.bytecode.object
            };
        }

        // Fallback: try to compile with forge
        const { execSync } = require('child_process');
        try {
            execSync(`forge build --contracts ${contractPath}.sol`, { stdio: 'inherit' });
            const artifact = JSON.parse(fs.readFileSync(foundryPath, 'utf8'));
            return {
                abi: artifact.abi,
                bytecode: artifact.bytecode.object
            };
        } catch (error) {
            throw new Error(`Failed to load contract artifact for ${contractPath}: ${error.message}`);
        }
    }

    async deployContract(contractPath, constructorArgs = [], network = 'fuji', contractName = null) {
        const spinner = ora(`Deploying ${contractName || path.basename(contractPath)} on ${network}`).start();
        
        try {
            const artifact = await this.loadContractArtifact(contractPath);
            const wallet = this.wallets[network];
            
            const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
            
            const gasEstimate = await factory.getDeployTransaction(...constructorArgs).then(tx => 
                wallet.estimateGas(tx)
            );
            
            const contract = await factory.deploy(...constructorArgs, {
                gasLimit: gasEstimate * 120n / 100n // 20% buffer
            });
            
            await contract.waitForDeployment();
            const address = await contract.getAddress();
            
            spinner.succeed(`${contractName || path.basename(contractPath)} deployed at: ${chalk.green(address)}`);
            
            // Save address to file
            const fileName = `${network}_${contractName || path.basename(contractPath)}.txt`;
            fs.writeFileSync(path.join('deployed_addresses', fileName), address);
            
            // Save ABI
            const abiFileName = `${contractName || path.basename(contractPath)}.json`;
            fs.writeFileSync(path.join('abi', abiFileName), JSON.stringify(artifact.abi, null, 2));
            
            return { contract, address, abi: artifact.abi };
            
        } catch (error) {
            spinner.fail(`Failed to deploy ${contractName || path.basename(contractPath)}: ${error.message}`);
            throw error;
        }
    }

    async sendTransaction(contract, methodName, args = [], value = 0) {
        const spinner = ora(`Calling ${methodName}`).start();
        
        try {
            const tx = await contract[methodName](...args, value ? { value } : {});
            const receipt = await tx.wait();
            
            spinner.succeed(`${methodName} successful. Gas used: ${receipt.gasUsed.toString()}`);
            return receipt;
            
        } catch (error) {
            spinner.fail(`${methodName} failed: ${error.message}`);
            throw error;
        }
    }

    async deployTeleporterRegistry(network, messengerAddress) {
        console.log(chalk.blue(`\n🏗️  Deploying TeleporterRegistry on ${network}...`));
        
        // Constructor args: ProtocolRegistryEntry[] memory initialEntries
        const initialEntries = [
            [this.config.teleporter.version, messengerAddress]
        ];
        
        const result = await this.deployContract(
            'contracts/teleporter/registry/TeleporterRegistry',
            [initialEntries],
            network,
            'TeleporterRegistry'
        );
        
        this.deployedAddresses[`${network}_TeleporterRegistry`] = result.address;
        return result;
    }

    async deployTeleporterMessenger(network) {
        console.log(chalk.blue(`\n📨 Deploying TeleporterMessenger on ${network}...`));
        
        const result = await this.deployContract(
            'contracts/teleporter/TeleporterMessenger',
            [], // No constructor args
            network,
            'TeleporterMessenger'
        );
        
        this.deployedAddresses[`${network}_TeleporterMessenger`] = result.address;
        return result;
    }

    async deployERC20Token(network = 'fuji') {
        console.log(chalk.blue(`\n🪙 Deploying ERC20 Token on ${network}...`));
        
        const result = await this.deployContract(
            'contracts/ictt/mocks/ExampleERC20Decimals',
            [this.config.token.decimals],
            network,
            'ExampleERC20Decimals'
        );
        
        this.deployedAddresses[`${network}_ExampleERC20Decimals`] = result.address;
        return result;
    }

    async deployERC20TokenHome(network = 'fuji') {
        console.log(chalk.blue(`\n🏠 Deploying ERC20TokenHome on ${network}...`));
        
        const registryAddress = this.deployedAddresses[`${network}_TeleporterRegistry`];
        const tokenAddress = this.deployedAddresses[`${network}_ExampleERC20Decimals`];
        
        const constructorArgs = [
            registryAddress,
            this.config.deployer.address, // teleporter manager
            this.config.teleporter.minVersion,
            tokenAddress,
            this.config.token.decimals
        ];
        
        const result = await this.deployContract(
            'contracts/ictt/TokenHome/ERC20TokenHome',
            constructorArgs,
            network,
            'ERC20TokenHome'
        );
        
        this.deployedAddresses[`${network}_ERC20TokenHome`] = result.address;
        return result;
    }

    async deployNativeTokenRemote(network = 'subnet') {
        console.log(chalk.blue(`\n🌐 Deploying NativeTokenRemote on ${network}...`));
        
        const registryAddress = this.deployedAddresses[`${network}_TeleporterRegistry`];
        const homeBlockchainId = this.config.fuji.blockchainId;
        const homeTokenAddress = this.deployedAddresses['fuji_ERC20TokenHome'];
        
        // TokenRemoteSettings struct
        const settings = [
            registryAddress,           // teleporterRegistryAddress
            this.config.deployer.address, // teleporterManager  
            this.config.teleporter.minVersion, // minTeleporterVersion
            homeBlockchainId,          // tokenHomeBlockchainID
            homeTokenAddress,          // tokenHomeAddress
            this.config.token.decimals // tokenDecimals
        ];
        
        const constructorArgs = [
            settings,
            "AVAX",                    // nativeAssetSymbol
            ethers.parseEther("1"),    // initialReserveImbalance (1 ether)
            0                          // burnedFeesReportingRewardPercentage
        ];
        
        const result = await this.deployContract(
            'contracts/ictt/TokenRemote/NativeTokenRemote',
            constructorArgs,
            network,
            'NativeTokenRemote'
        );
        
        this.deployedAddresses[`${network}_NativeTokenRemote`] = result.address;
        return result;
    }

    async initializeTeleporterMessengers() {
        console.log(chalk.blue(`\n🔧 Initializing TeleporterMessenger blockchain IDs...`));
        
        // Initialize Fuji TeleporterMessenger
        const fujiMessenger = new ethers.Contract(
            this.deployedAddresses.fuji_TeleporterMessenger,
            (await this.loadContractArtifact('contracts/teleporter/TeleporterMessenger')).abi,
            this.wallets.fuji
        );
        
        await this.sendTransaction(fujiMessenger, 'initializeBlockchainID');
        
        // Initialize Subnet TeleporterMessenger
        const subnetMessenger = new ethers.Contract(
            this.deployedAddresses.subnet_TeleporterMessenger,
            (await this.loadContractArtifact('contracts/teleporter/TeleporterMessenger')).abi,
            this.wallets.subnet
        );
        
        await this.sendTransaction(subnetMessenger, 'initializeBlockchainID');
    }

    async verifyDeployments() {
        console.log(chalk.blue(`\n✅ Verifying deployments...`));
        
        const verifications = [
            {
                name: 'Fuji TeleporterMessenger blockchain ID',
                check: async () => {
                    const contract = new ethers.Contract(
                        this.deployedAddresses.fuji_TeleporterMessenger,
                        ['function blockchainID() view returns (bytes32)'],
                        this.providers.fuji
                    );
                    return await contract.blockchainID();
                }
            },
            {
                name: 'Subnet TeleporterMessenger blockchain ID', 
                check: async () => {
                    const contract = new ethers.Contract(
                        this.deployedAddresses.subnet_TeleporterMessenger,
                        ['function blockchainID() view returns (bytes32)'],
                        this.providers.subnet
                    );
                    return await contract.blockchainID();
                }
            },
            {
                name: 'ERC20 Token total supply',
                check: async () => {
                    const contract = new ethers.Contract(
                        this.deployedAddresses.fuji_ExampleERC20Decimals,
                        ['function totalSupply() view returns (uint256)'],
                        this.providers.fuji
                    );
                    return ethers.formatEther(await contract.totalSupply());
                }
            }
        ];
        
        for (const verification of verifications) {
            try {
                const result = await verification.check();
                console.log(chalk.green(`✅ ${verification.name}: ${result}`));
            } catch (error) {
                console.log(chalk.red(`❌ ${verification.name}: ${error.message}`));
            }
        }
    }

    async saveDeploymentSummary() {
        const summary = {
            timestamp: new Date().toISOString(),
            networks: {
                fuji: {
                    rpcUrl: this.config.fuji.rpcUrl,
                    chainId: this.config.fuji.chainId,
                    blockchainId: this.config.fuji.blockchainId
                },
                subnet: {
                    rpcUrl: this.config.subnet.rpcUrl,
                    chainId: this.config.subnet.chainId,
                    blockchainId: this.config.subnet.blockchainId
                }
            },
            contracts: this.deployedAddresses,
            config: this.config
        };
        
        fs.writeFileSync('deployed_addresses/deployment_summary.json', JSON.stringify(summary, null, 2));
        console.log(chalk.green('\n📄 Deployment summary saved to deployed_addresses/deployment_summary.json'));
    }

    async deploy() {
        console.log(chalk.bold.blue('🚀 Starting ICTT Deployment Process\n'));
        console.log(chalk.yellow('================================'));
        
        try {
            // Phase 1: Deploy TeleporterMessenger contracts first (needed for Registry constructors)
            const fujiMessenger = await this.deployTeleporterMessenger('fuji');
            const subnetMessenger = await this.deployTeleporterMessenger('subnet');
            
            // Phase 2: Deploy TeleporterRegistry contracts with Messenger addresses
            await this.deployTeleporterRegistry('fuji', fujiMessenger.address);
            await this.deployTeleporterRegistry('subnet', subnetMessenger.address);
            
            // Phase 3: Initialize TeleporterMessenger blockchain IDs
            await this.initializeTeleporterMessengers();
            
            // Phase 4: Deploy ERC20 Token on Fuji
            await this.deployERC20Token('fuji');
            
            // Phase 5: Deploy ERC20TokenHome on Fuji
            await this.deployERC20TokenHome('fuji');
            
            // Phase 6: Deploy NativeTokenRemote on Subnet
            await this.deployNativeTokenRemote('subnet');
            
            // Phase 7: Verify deployments
            await this.verifyDeployments();
            
            // Phase 8: Save deployment summary
            await this.saveDeploymentSummary();
            
            console.log(chalk.bold.green('\n🎉 ICTT Deployment Complete!'));
            console.log(chalk.yellow('================================'));
            console.log(chalk.blue('\n📋 Next Steps:'));
            console.log(chalk.white('1. Run: npm run register'));
            console.log(chalk.white('2. Wait for ICM relayer to process registration'));
            console.log(chalk.white('3. Run: npm run test'));
            
        } catch (error) {
            console.error(chalk.red('\n❌ Deployment failed:'), error.message);
            process.exit(1);
        }
    }
}

// Main execution
if (require.main === module) {
    const deployer = new ICTTDeployer();
    deployer.deploy().catch(console.error);
}

module.exports = ICTTDeployer; 