// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {DeployFuji} from "../script/DeployFuji.s.sol";
import {SeedFuji} from "../script/SeedFuji.s.sol";
import {ResetDemo} from "../script/ResetDemo.s.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {Compute402Router} from "../src/Compute402Router.sol";
import {INodeRevenueToken} from "../src/interfaces/INodeRevenueToken.sol";

/// @title DeployAndScriptsTest
/// @notice Local simulation tests verifying `DeployFuji`, `SeedFuji`, and `ResetDemo` end-to-end
///         including JSON manifest generation/updates, idempotency, and post-slash demo reset.
contract DeployAndScriptsTest is Test {
    DeployFuji internal deployScript;
    SeedFuji internal seedScript;
    ResetDemo internal resetScript;

    uint256 internal deployerPk;
    address internal deployer;
    address internal agent;
    address internal externalInvestor;

    // Isolated per-test temporary JSON paths inside authorized `../packages/web3`; removed after each test.
    string internal constant LIFECYCLE_MANIFEST = "../packages/web3/test-lifecycle.fuji.tmp.json";
    string internal constant IDEMPOTENCY_MANIFEST = "../packages/web3/test-idempotency.fuji.tmp.json";
    string internal constant EXTERNAL_MANIFEST = "../packages/web3/test-external.fuji.tmp.json";

    function setUp() public {
        vm.warp(1_700_000_000);

        deployerPk = 0xDE910;
        deployer = vm.addr(deployerPk);
        agent = makeAddr("agent");
        externalInvestor = makeAddr("externalInvestor");

        vm.deal(deployer, 10 ether);
        vm.deal(agent, 1 ether);

        deployScript = new DeployFuji();
        seedScript = new SeedFuji();
        resetScript = new ResetDemo();
    }

    function _cleanupManifest(string memory path) internal {
        if (vm.exists(path)) {
            vm.removeFile(path);
        }
    }

    function _triggerThreeTimeoutsAndSlash(
        MockUSDC usdc,
        NodeRegistryAndVault registry,
        Compute402Router router,
        uint256 nodeId
    ) internal {
        usdc.mint(agent, 10_000);
        for (uint256 i = 0; i < 3; i++) {
            bytes32 reqId = keccak256(abi.encodePacked("script-reset-timeout-", i));
            vm.startPrank(agent);
            usdc.approve(address(router), 2_000);
            router.lockEscrow(reqId, nodeId, 2_000);
            vm.stopPrank();

            vm.warp(block.timestamp + router.escrowTTL());
            router.refundExpired(reqId);
        }
        registry.slashNode(nodeId);
    }

    function test_DeploySeedAndResetLifecycle() public {
        // 1. DeployFuji (USE_TEST_USDC = true)
        DeployFuji.DeployResult memory deployed = deployScript.execute(
            deployerPk,
            true,
            deployScript.OFFICIAL_FUJI_USDC(),
            deployer,
            deployScript.DEFAULT_MIN_BOND(),
            deployScript.DEFAULT_ESCROW_TTL(),
            LIFECYCLE_MANIFEST
        );

        MockUSDC usdc = MockUSDC(deployed.usdc);
        NodeRegistryAndVault registry = NodeRegistryAndVault(payable(deployed.registry));
        Compute402Router router = Compute402Router(deployed.router);

        assertEq(registry.router(), address(router));
        assertEq(router.escrowTTL(), 8);
        assertEq(registry.minBond(), 0.2 ether);
        assertEq(usdc.balanceOf(deployer), 10_000e6);

        // Verify DeployFuji JSON schema
        {
            string memory rawDeployJson = vm.readFile(LIFECYCLE_MANIFEST);
            assertEq(vm.parseJsonUint(rawDeployJson, ".chainId"), 43113);
            assertEq(vm.parseJsonString(rawDeployJson, ".network"), "avalanche-fuji");
            assertEq(vm.parseJsonAddress(rawDeployJson, ".registry"), address(registry));
            assertEq(vm.parseJsonAddress(rawDeployJson, ".router"), address(router));
            assertEq(vm.parseJsonAddress(rawDeployJson, ".usdc"), address(usdc));
            assertTrue(vm.parseJsonBool(rawDeployJson, ".useTestUsdc"));
            assertEq(vm.parseJsonUint(rawDeployJson, ".escrowTTL"), 8);
            assertEq(vm.parseJsonString(rawDeployJson, ".minBondWei"), vm.toString(uint256(0.2 ether)));
            assertEq(vm.parseJsonAddress(rawDeployJson, ".deployer"), deployer);
        }

        // 2. SeedFuji -> Node 1 & Node 2 active with 0.2 ether bonds, Node 1 seeded with 2e18 shares
        SeedFuji.SeedResult memory seeded = seedScript.execute(
            deployerPk, seedScript.DEFAULT_NODE_A_URI(), seedScript.DEFAULT_NODE_B_URI(), LIFECYCLE_MANIFEST
        );

        assertEq(seeded.nodeAId, 1);
        assertEq(seeded.nodeBId, 2);

        NodeRegistryAndVault.NodeInfo memory node1 = registry.nodes(1);
        NodeRegistryAndVault.NodeInfo memory node2 = registry.nodes(2);
        assertTrue(node1.isActive);
        assertTrue(node2.isActive);
        assertEq(node1.avaxBond, 0.2 ether);
        assertEq(node2.avaxBond, 0.2 ether);
        assertEq(node1.metadataURI, seedScript.DEFAULT_NODE_A_URI());
        assertEq(node2.metadataURI, seedScript.DEFAULT_NODE_B_URI());
        assertEq(INodeRevenueToken(seeded.nodeARevenueToken).totalSupply(), 2e18);
        assertEq(INodeRevenueToken(seeded.nodeBRevenueToken).totalSupply(), 0);

        // Verify SeedFuji JSON updates
        {
            string memory rawSeedJson = vm.readFile(LIFECYCLE_MANIFEST);
            assertEq(vm.parseJsonUint(rawSeedJson, ".nodeAId"), 1);
            assertEq(vm.parseJsonAddress(rawSeedJson, ".nodeARevenueToken"), seeded.nodeARevenueToken);
            assertEq(vm.parseJsonString(rawSeedJson, ".nodeAName"), "GIKI-RTX4060-Hostel11");
            assertEq(vm.parseJsonUint(rawSeedJson, ".nodeBId"), 2);
            assertEq(vm.parseJsonAddress(rawSeedJson, ".nodeBRevenueToken"), seeded.nodeBRevenueToken);
            assertEq(vm.parseJsonString(rawSeedJson, ".nodeBName"), "Islamabad-RTX4090-Backup");
        }

        // 3. Simulate 3 timeouts on Node 1 -> slashNode(1) -> partial clawback (1e18 shares) + mutated TTL
        _triggerThreeTimeoutsAndSlash(usdc, registry, router, 1);
        assertTrue(registry.nodes(1).isSlashed);
        assertEq(registry.nodes(1).avaxBond, 0.1 ether);

        vm.prank(deployer);
        registry.clawbackUnvested(1, 1e18);
        assertEq(INodeRevenueToken(seeded.nodeARevenueToken).totalSupply(), 1e18);
        assertTrue(registry.nodes(1).hasClawbackOccurred);

        vm.prank(deployer);
        router.setEscrowTTL(25);
        assertEq(router.escrowTTL(), 25);

        // 4. Run ResetDemo -> finishes remaining 1e18 clawback, tops up 0.1 ether, reactivates Node 1,
        //    restores escrowTTL == 8, and re-seeds 2e18 shares!
        resetScript.execute(deployerPk, LIFECYCLE_MANIFEST);

        NodeRegistryAndVault.NodeInfo memory resetNode1 = registry.nodes(1);
        assertTrue(resetNode1.isActive);
        assertFalse(resetNode1.isSlashed);
        assertFalse(resetNode1.hasClawbackOccurred);
        assertEq(resetNode1.avaxBond, 0.2 ether);
        assertEq(resetNode1.consecutiveFailures, 0);
        assertEq(INodeRevenueToken(seeded.nodeARevenueToken).totalSupply(), 2e18);
        assertEq(router.escrowTTL(), 8);

        _cleanupManifest(LIFECYCLE_MANIFEST);
    }

    function test_SeedIdempotency() public {
        DeployFuji.DeployResult memory deployed = deployScript.execute(
            deployerPk,
            true,
            deployScript.OFFICIAL_FUJI_USDC(),
            deployer,
            deployScript.DEFAULT_MIN_BOND(),
            deployScript.DEFAULT_ESCROW_TTL(),
            IDEMPOTENCY_MANIFEST
        );

        NodeRegistryAndVault registry = NodeRegistryAndVault(payable(deployed.registry));

        SeedFuji.SeedResult memory firstSeed = seedScript.execute(
            deployerPk, seedScript.DEFAULT_NODE_A_URI(), seedScript.DEFAULT_NODE_B_URI(), IDEMPOTENCY_MANIFEST
        );
        assertEq(registry.nextNodeId(), 3);

        // Running SeedFuji a second time must not register Node 3 or Node 4 and must keep supply at 2e18
        SeedFuji.SeedResult memory secondSeed = seedScript.execute(
            deployerPk, seedScript.DEFAULT_NODE_A_URI(), seedScript.DEFAULT_NODE_B_URI(), IDEMPOTENCY_MANIFEST
        );

        assertEq(registry.nextNodeId(), 3);
        assertEq(secondSeed.nodeARevenueToken, firstSeed.nodeARevenueToken);
        assertEq(secondSeed.nodeBRevenueToken, firstSeed.nodeBRevenueToken);
        assertEq(INodeRevenueToken(secondSeed.nodeARevenueToken).totalSupply(), 2e18);

        _cleanupManifest(IDEMPOTENCY_MANIFEST);
    }

    function test_ResetDemoRevertsWhenExternalSharesRemain() public {
        DeployFuji.DeployResult memory deployed = deployScript.execute(
            deployerPk,
            true,
            deployScript.OFFICIAL_FUJI_USDC(),
            deployer,
            deployScript.DEFAULT_MIN_BOND(),
            deployScript.DEFAULT_ESCROW_TTL(),
            EXTERNAL_MANIFEST
        );

        MockUSDC usdc = MockUSDC(deployed.usdc);
        NodeRegistryAndVault registry = NodeRegistryAndVault(payable(deployed.registry));
        Compute402Router router = Compute402Router(deployed.router);

        SeedFuji.SeedResult memory seeded = seedScript.execute(
            deployerPk, seedScript.DEFAULT_NODE_A_URI(), seedScript.DEFAULT_NODE_B_URI(), EXTERNAL_MANIFEST
        );

        // Transfer 1e18 shares to an external investor, slash Node 1, and let deployer claw back only their 1e18
        vm.prank(deployer);
        IERC20(seeded.nodeARevenueToken).transfer(externalInvestor, 1e18);

        _triggerThreeTimeoutsAndSlash(usdc, registry, router, 1);

        vm.prank(deployer);
        registry.clawbackUnvested(1, 1e18);

        // ResetDemo must revert clearly because externalInvestor still holds 1e18 unburned shares
        vm.expectRevert(bytes("ExternalSharesRemain"));
        resetScript.execute(deployerPk, EXTERNAL_MANIFEST);

        _cleanupManifest(EXTERNAL_MANIFEST);
    }
}
