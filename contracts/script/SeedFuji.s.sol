// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {INodeRevenueToken} from "../src/interfaces/INodeRevenueToken.sol";

/// @title SeedFuji
/// @notice Idempotently seeds Node 1 (`GIKI-RTX4060-Hostel11`) and Node 2 (`Islamabad-RTX4090-Backup`),
///         purchases initial shares on Node 1 when deployer USDC >= 0.20 USDC, and updates `deployments.fuji.json`.
contract SeedFuji is Script {
    uint256 public constant MAX_SHARES = 100e18;
    uint256 public constant SHARE_PRICE_USDC = 100_000; // $0.10 per whole share (6 decimals)
    uint256 public constant TARGET_REVENUE_FULL_VEST = 8_000; // $0.008 (4 inferences @ $0.002 -> 25% vest/inference)
    uint256 public constant INITIAL_SHARES_TO_BUY = 2e18; // $0.20 USDC
    uint256 public constant INITIAL_BUY_COST_USDC = 200_000;

    string public constant DEFAULT_NODE_A_URI = "https://node-a.compute402.dev|GIKI-RTX4060-Hostel11";
    string public constant DEFAULT_NODE_B_URI = "https://node-b.compute402.dev|Islamabad-RTX4090-Backup";
    string public constant DEPLOYMENTS_PATH = "../packages/web3/deployments.fuji.json";

    struct ExistingDeployment {
        address usdc;
        bool useTestUsdc;
        address treasury;
        address registry;
        address router;
        uint256 escrowTTL;
        string minBondWei;
        address deployer;
    }

    struct SeedResult {
        uint256 nodeAId;
        address nodeARevenueToken;
        uint256 nodeBId;
        address nodeBRevenueToken;
    }

    /// @notice Standard Foundry script entrypoint reading env vars and `../packages/web3/deployments.fuji.json`.
    function run() external returns (SeedResult memory result) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        string memory nodeAUri = vm.envOr("NODE_A_URI", DEFAULT_NODE_A_URI);
        string memory nodeBUri = vm.envOr("NODE_B_URI", DEFAULT_NODE_B_URI);

        result = execute(deployerKey, nodeAUri, nodeBUri, DEPLOYMENTS_PATH);
    }

    /// @notice Idempotently registers Node 1 & Node 2, buys initial shares on Node 1, and updates the manifest JSON.
    /// @param deployerKey Private key used for `vm.startBroadcast`.
    /// @param nodeAUri Metadata URI for Node 1 (`GIKI-RTX4060-Hostel11`).
    /// @param nodeBUri Metadata URI for Node 2 (`Islamabad-RTX4090-Backup`).
    /// @param deploymentsPath Path to the deployment JSON manifest to read and update.
    /// @return result Seeded node IDs and their `NodeRevenueToken` addresses.
    function execute(uint256 deployerKey, string memory nodeAUri, string memory nodeBUri, string memory deploymentsPath)
        public
        returns (SeedResult memory result)
    {
        address deployer = vm.addr(deployerKey);
        ExistingDeployment memory dep = _readExistingDeployment(deploymentsPath);

        NodeRegistryAndVault registry = NodeRegistryAndVault(payable(dep.registry));
        uint256 bond = registry.minBond();

        vm.startBroadcast(deployerKey);
        if (registry.nextNodeId() == 1) {
            registry.registerNode{value: bond}(
                nodeAUri, "Compute402 GIKI-4060", "G4060", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_FULL_VEST
            );
            registry.registerNode{value: bond}(
                nodeBUri, "Compute402 ISB-4090", "ISB4090", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_FULL_VEST
            );
        } else {
            console2.log("Nodes already seeded, skipping registration");
        }

        (, address node1Token,) = registry.getNodeExecutionInfo(1);
        (, address node2Token,) = registry.getNodeExecutionInfo(2);

        if (INodeRevenueToken(node1Token).totalSupply() == 0) {
            if (IERC20(dep.usdc).balanceOf(deployer) >= INITIAL_BUY_COST_USDC) {
                IERC20(dep.usdc).approve(address(registry), INITIAL_BUY_COST_USDC);
                registry.buyShares(1, INITIAL_SHARES_TO_BUY);
            } else {
                console2.log(
                    "WARN: Deployer USDC < 0.20 USDC; skipped initial buyShares on Node 1. Fund via Circle faucet and run ResetDemo."
                );
            }
        }
        vm.stopBroadcast();

        result = SeedResult({nodeAId: 1, nodeARevenueToken: node1Token, nodeBId: 2, nodeBRevenueToken: node2Token});

        _writeSeededJson(deploymentsPath, dep, result);
        _logSeedSummary(dep, result);
    }

    function _readExistingDeployment(string memory deploymentsPath)
        internal
        view
        returns (ExistingDeployment memory dep)
    {
        string memory raw = vm.readFile(deploymentsPath);
        dep.usdc = vm.parseJsonAddress(raw, ".usdc");
        dep.useTestUsdc = vm.parseJsonBool(raw, ".useTestUsdc");
        dep.treasury = vm.parseJsonAddress(raw, ".treasury");
        dep.registry = vm.parseJsonAddress(raw, ".registry");
        dep.router = vm.parseJsonAddress(raw, ".router");
        dep.escrowTTL = vm.parseJsonUint(raw, ".escrowTTL");
        dep.minBondWei = vm.parseJsonString(raw, ".minBondWei");
        dep.deployer = vm.parseJsonAddress(raw, ".deployer");
    }

    function _writeSeededJson(string memory deploymentsPath, ExistingDeployment memory dep, SeedResult memory result)
        internal
    {
        string memory obj = "compute402_fuji_seeded";
        vm.serializeUint(obj, "chainId", 43113);
        vm.serializeString(obj, "network", "avalanche-fuji");
        vm.serializeAddress(obj, "usdc", dep.usdc);
        vm.serializeBool(obj, "useTestUsdc", dep.useTestUsdc);
        vm.serializeAddress(obj, "treasury", dep.treasury);
        vm.serializeAddress(obj, "registry", dep.registry);
        vm.serializeAddress(obj, "router", dep.router);
        vm.serializeUint(obj, "escrowTTL", dep.escrowTTL);
        vm.serializeString(obj, "minBondWei", dep.minBondWei);
        vm.serializeAddress(obj, "deployer", dep.deployer);
        vm.serializeUint(obj, "nodeAId", result.nodeAId);
        vm.serializeAddress(obj, "nodeARevenueToken", result.nodeARevenueToken);
        vm.serializeString(obj, "nodeAName", "GIKI-RTX4060-Hostel11");
        vm.serializeUint(obj, "nodeBId", result.nodeBId);
        vm.serializeAddress(obj, "nodeBRevenueToken", result.nodeBRevenueToken);
        string memory json = vm.serializeString(obj, "nodeBName", "Islamabad-RTX4090-Backup");

        vm.writeJson(json, deploymentsPath);
    }

    function _logSeedSummary(ExistingDeployment memory dep, SeedResult memory result) internal pure {
        console2.log("=== Compute402 Avalanche Fuji Seed Complete ===");
        console2.log("Node 1 (GIKI-RTX4060-Hostel11) Token:  ", result.nodeARevenueToken);
        console2.log("Node 2 (Islamabad-RTX4090-Backup) Token:", result.nodeBRevenueToken);
        console2.log("Verify Node 1 RevenueToken:");
        console2.log(
            string.concat(
                "forge verify-contract ",
                vm.toString(result.nodeARevenueToken),
                " src/NodeRevenueToken.sol:NodeRevenueToken --chain fuji --constructor-args $(cast abi-encode \"constructor(string,string,uint256,address,address,address)\" \"Compute402 GIKI-4060\" \"G4060\" 1 ",
                vm.toString(dep.registry),
                " ",
                vm.toString(dep.router),
                " ",
                vm.toString(dep.usdc),
                ")"
            )
        );
        console2.log("Verify Node 2 RevenueToken:");
        console2.log(
            string.concat(
                "forge verify-contract ",
                vm.toString(result.nodeBRevenueToken),
                " src/NodeRevenueToken.sol:NodeRevenueToken --chain fuji --constructor-args $(cast abi-encode \"constructor(string,string,uint256,address,address,address)\" \"Compute402 ISB-4090\" \"ISB4090\" 2 ",
                vm.toString(dep.registry),
                " ",
                vm.toString(dep.router),
                " ",
                vm.toString(dep.usdc),
                ")"
            )
        );
    }
}
