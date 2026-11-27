// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {Compute402Router} from "../src/Compute402Router.sol";

/// @title DeployFuji
/// @notice Deploys `NodeRegistryAndVault` and `Compute402Router` (plus optional `MockUSDC` when `USE_TEST_USDC=true`),
///         wires `registry.setRouter`, and writes `../packages/web3/deployments.fuji.json`.
contract DeployFuji is Script {
    /// @notice Official Circle USDC contract on Avalanche Fuji C-Chain (chainId 43113).
    address public constant OFFICIAL_FUJI_USDC = 0x5425890298aed601595a70AB815c96711a31Bc65;

    /// @notice Default minimum AVAX collateral bond per compute node (0.2 AVAX).
    uint256 public constant DEFAULT_MIN_BOND = 0.2 ether;

    /// @notice Default x402 escrow timeout window in seconds for live demos (8s).
    uint64 public constant DEFAULT_ESCROW_TTL = 8;

    /// @notice Canonical Avalanche Fuji deployment manifest path consumed by `/packages/web3`.
    string public constant DEPLOYMENTS_PATH = "../packages/web3/deployments.fuji.json";

    /// @notice Structured return payload describing deployed contracts and configuration.
    struct DeployResult {
        address usdc;
        bool useTestUsdc;
        address treasury;
        address registry;
        address router;
        uint64 escrowTTL;
        uint256 minBondWei;
        address deployer;
    }

    /// @notice Standard Foundry script entrypoint reading configuration from environment variables.
    function run() external returns (DeployResult memory result) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);
        bool useTestUsdc = vm.envOr("USE_TEST_USDC", false);
        address usdcAddr = vm.envOr("FUJI_USDC_ADDRESS", OFFICIAL_FUJI_USDC);
        address treasury = vm.envOr("TREASURY_ADDRESS", deployer);
        uint256 minBond = vm.envOr("MIN_BOND", DEFAULT_MIN_BOND);
        uint64 escrowTTL = uint64(vm.envOr("ESCROW_TTL", uint256(DEFAULT_ESCROW_TTL)));

        result = execute(deployerKey, useTestUsdc, usdcAddr, treasury, minBond, escrowTTL, DEPLOYMENTS_PATH);
    }

    /// @notice Executes the deployment, wires the router, writes the JSON manifest, and logs Snowtrace links.
    /// @param deployerKey Private key used for `vm.startBroadcast`.
    /// @param useTestUsdc When true, deploys and mints 10,000 `MockUSDC` to `deployer` instead of using `usdcAddr`.
    /// @param usdcAddr Existing USDC address (used when `useTestUsdc` is false).
    /// @param treasury Protocol treasury recipient address.
    /// @param minBond Minimum AVAX bond in wei.
    /// @param escrowTTL Initial router escrow timeout in seconds (`5..300`).
    /// @param deploymentsPath Output path for the deployment JSON manifest.
    /// @return result Deployed addresses and configuration.
    function execute(
        uint256 deployerKey,
        bool useTestUsdc,
        address usdcAddr,
        address treasury,
        uint256 minBond,
        uint64 escrowTTL,
        string memory deploymentsPath
    ) public returns (DeployResult memory result) {
        address deployer = vm.addr(deployerKey);

        vm.startBroadcast(deployerKey);
        if (useTestUsdc) {
            MockUSDC mock = new MockUSDC();
            mock.mint(deployer, 10_000e6);
            usdcAddr = address(mock);
        }

        NodeRegistryAndVault registry = new NodeRegistryAndVault(usdcAddr, treasury, minBond);
        Compute402Router router = new Compute402Router(usdcAddr, address(registry), treasury, escrowTTL);
        registry.setRouter(address(router));
        vm.stopBroadcast();

        result = DeployResult({
            usdc: usdcAddr,
            useTestUsdc: useTestUsdc,
            treasury: treasury,
            registry: address(registry),
            router: address(router),
            escrowTTL: escrowTTL,
            minBondWei: minBond,
            deployer: deployer
        });

        _writeDeploymentsJson(deploymentsPath, result);
        _logSummary(result, deploymentsPath);
    }

    function _writeDeploymentsJson(string memory deploymentsPath, DeployResult memory result) internal {
        vm.createDir("../packages/web3", true);

        string memory obj = "compute402_fuji_deploy";
        vm.serializeUint(obj, "chainId", 43113);
        vm.serializeString(obj, "network", "avalanche-fuji");
        vm.serializeAddress(obj, "usdc", result.usdc);
        vm.serializeBool(obj, "useTestUsdc", result.useTestUsdc);
        vm.serializeAddress(obj, "treasury", result.treasury);
        vm.serializeAddress(obj, "registry", result.registry);
        vm.serializeAddress(obj, "router", result.router);
        vm.serializeUint(obj, "escrowTTL", result.escrowTTL);
        vm.serializeString(obj, "minBondWei", vm.toString(result.minBondWei));
        string memory json = vm.serializeAddress(obj, "deployer", result.deployer);

        vm.writeJson(json, deploymentsPath);
    }

    function _logSummary(DeployResult memory result, string memory deploymentsPath) internal pure {
        console2.log("=== Compute402 Avalanche Fuji Deployment Complete ===");
        console2.log("Manifest: ", deploymentsPath);
        console2.log("Deployer: ", result.deployer);
        console2.log("Treasury: ", result.treasury);
        console2.log("USDC:     ", result.usdc);
        console2.log("Registry: ", result.registry);
        console2.log("Router:   ", result.router);
        console2.log(
            "Registry Snowtrace:", string.concat("https://testnet.snowtrace.io/address/", vm.toString(result.registry))
        );
        console2.log(
            "Router Snowtrace:  ", string.concat("https://testnet.snowtrace.io/address/", vm.toString(result.router))
        );
        console2.log(
            "USDC Snowtrace:    ", string.concat("https://testnet.snowtrace.io/address/", vm.toString(result.usdc))
        );
    }
}
