// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {Compute402Router} from "../src/Compute402Router.sol";
import {INodeRevenueToken} from "../src/interfaces/INodeRevenueToken.sol";

/// @title ResetDemo
/// @notice 1-command reset script between live hackathon judge rounds: finishes any deployer-owned clawback,
///         tops up exact AVAX bond deficits, reactivates slashed nodes, restores `escrowTTL == 8`, and re-seeds
///         `2e18` shares on Node 1 when its supply is zero.
contract ResetDemo is Script {
    uint64 public constant TARGET_ESCROW_TTL = 8;
    uint256 public constant INITIAL_SHARES_TO_BUY = 2e18;
    uint256 public constant INITIAL_BUY_COST_USDC = 200_000;
    string public constant DEPLOYMENTS_PATH = "../packages/web3/deployments.fuji.json";

    /// @notice Standard Foundry script entrypoint reading `PRIVATE_KEY` and `../packages/web3/deployments.fuji.json`.
    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        execute(deployerKey, DEPLOYMENTS_PATH);
    }

    /// @notice Executes the full demo reset sequence against the contracts listed in `deploymentsPath`.
    /// @param deployerKey Private key of the host/owner used for `vm.startBroadcast`.
    /// @param deploymentsPath Path to the deployment JSON manifest.
    function execute(uint256 deployerKey, string memory deploymentsPath) public {
        address deployer = vm.addr(deployerKey);
        string memory raw = vm.readFile(deploymentsPath);

        NodeRegistryAndVault registry = NodeRegistryAndVault(payable(vm.parseJsonAddress(raw, ".registry")));
        Compute402Router router = Compute402Router(vm.parseJsonAddress(raw, ".router"));
        address usdc = vm.parseJsonAddress(raw, ".usdc");
        uint256 minBond = registry.minBond();

        uint256 nextId = registry.nextNodeId();
        if (nextId > 1) {
            _ensureNoExternalSharesRemain(registry, deployer, 1);
        }
        if (nextId > 2) {
            _ensureNoExternalSharesRemain(registry, deployer, 2);
        }

        vm.startBroadcast(deployerKey);
        if (router.escrowTTL() != TARGET_ESCROW_TTL && router.owner() == deployer) {
            router.setEscrowTTL(TARGET_ESCROW_TTL);
        }

        if (nextId > 1) {
            _resetNode(registry, usdc, deployer, 1, minBond, true);
        }
        if (nextId > 2) {
            _resetNode(registry, usdc, deployer, 2, minBond, false);
        }
        vm.stopBroadcast();

        _logReadyStatus(registry, router);
    }

    function _ensureNoExternalSharesRemain(NodeRegistryAndVault registry, address deployer, uint256 nodeId)
        internal
        view
    {
        NodeRegistryAndVault.NodeInfo memory info = registry.nodes(nodeId);
        if (info.isSlashed && info.hasClawbackOccurred) {
            uint256 supply = INodeRevenueToken(info.revenueToken).totalSupply();
            if (supply > 0 && IERC20(info.revenueToken).balanceOf(deployer) != supply) {
                console2.log(
                    "ACTION REQUIRED: External investor still holds shares on nodeId; finish clawback from that wallet before reset",
                    nodeId
                );
                revert("ExternalSharesRemain");
            }
        }
    }

    function _resetNode(
        NodeRegistryAndVault registry,
        address usdc,
        address deployer,
        uint256 nodeId,
        uint256 minBond,
        bool shouldEnsureShares
    ) internal {
        NodeRegistryAndVault.NodeInfo memory info = registry.nodes(nodeId);

        if (info.isSlashed) {
            if (info.hasClawbackOccurred) {
                uint256 supply = INodeRevenueToken(info.revenueToken).totalSupply();
                if (supply > 0) {
                    uint256 deployerBal = IERC20(info.revenueToken).balanceOf(deployer);
                    if (deployerBal == supply) {
                        registry.clawbackUnvested(nodeId, supply);
                    } else {
                        console2.log(
                            "ACTION REQUIRED: External investor still holds shares on nodeId; finish clawback from that wallet before reset",
                            nodeId
                        );
                        revert("ExternalSharesRemain");
                    }
                }
            }

            uint256 topUp = info.avaxBond < minBond ? minBond - info.avaxBond : 0;
            registry.topUpBondAndReactivate{value: topUp}(nodeId);
        }

        if (
            shouldEnsureShares && INodeRevenueToken(info.revenueToken).totalSupply() == 0
                && IERC20(usdc).balanceOf(deployer) >= INITIAL_BUY_COST_USDC
        ) {
            IERC20(usdc).approve(address(registry), INITIAL_BUY_COST_USDC);
            registry.buyShares(nodeId, INITIAL_SHARES_TO_BUY);
        }
    }

    function _logReadyStatus(NodeRegistryAndVault registry, Compute402Router router) internal view {
        console2.log("=== Compute402 Demo Reset Complete ===");
        console2.log("Router escrowTTL:", router.escrowTTL());

        if (registry.nextNodeId() > 1) {
            _logNodeStatus(registry, 1);
        }
        if (registry.nextNodeId() > 2) {
            _logNodeStatus(registry, 2);
        }
    }

    function _logNodeStatus(NodeRegistryAndVault registry, uint256 nodeId) internal view {
        NodeRegistryAndVault.NodeInfo memory info = registry.nodes(nodeId);
        uint256 supply = INodeRevenueToken(info.revenueToken).totalSupply();
        console2.log("Node ID:            ", nodeId);
        console2.log("  isActive:         ", info.isActive);
        console2.log("  avaxBond:         ", info.avaxBond);
        console2.log("  consecutiveFails: ", info.consecutiveFailures);
        console2.log("  totalSupply:      ", supply);
    }
}
