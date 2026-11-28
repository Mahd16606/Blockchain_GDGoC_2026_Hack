// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {NodeRevenueToken} from "../src/NodeRevenueToken.sol";
import {Compute402Router} from "../src/Compute402Router.sol";
import {ComputeLeaseManager} from "../src/ComputeLeaseManager.sol";

/// @title ComputeLeaseManagerTest
/// @notice Comprehensive unit, integration, and fuzz test suite for hourly dedicated GPU leasing,
///         10s epoch checkpoints, load-shedding refunds, 3-strike bond slashing, and dual-yield
///         USDC dividend pooling alongside `Compute402Router`.
contract ComputeLeaseManagerTest is Test {
    MockUSDC internal usdc;
    NodeRegistryAndVault internal registry;
    Compute402Router internal router;
    ComputeLeaseManager internal leaseManager;

    address internal treasury;
    address internal host;
    address internal investor;
    address internal operator;
    address internal stranger;

    uint256 internal renterPk;
    address internal renter;

    uint256 internal constant MIN_BOND = 0.2 ether;
    uint64 internal constant ESCROW_TTL = 8;
    uint256 internal constant EPOCH_DURATION = 10;
    uint256 internal constant HEARTBEAT_GRACE = 6;
    uint256 internal constant MAX_SHARES = 100e18;
    uint256 internal constant SHARE_PRICE_USDC = 100_000; // $0.10/share
    uint256 internal constant NODE_HOURLY_RATE = 400_000; // $0.40/hr -> $0.10/epoch
    uint256 internal constant TARGET_VEST_USDC = 400_000; // 4 epochs = 100% vest

    uint256 internal nodeId;
    NodeRevenueToken internal revenueToken;

    function setUp() public {
        vm.warp(1_700_000_000);

        treasury = makeAddr("treasury");
        host = makeAddr("host");
        investor = makeAddr("investor");
        operator = makeAddr("operator");
        stranger = makeAddr("stranger");
        renterPk = 0xA11CE402;
        renter = vm.addr(renterPk);

        vm.deal(host, 10 ether);
        vm.deal(investor, 2 ether);
        vm.deal(renter, 2 ether);

        usdc = new MockUSDC();
        registry = new NodeRegistryAndVault(address(usdc), treasury, MIN_BOND);
        router = new Compute402Router(address(usdc), address(registry), treasury, ESCROW_TTL);
        leaseManager =
            new ComputeLeaseManager(address(usdc), address(registry), treasury, EPOCH_DURATION, HEARTBEAT_GRACE);

        registry.setRouter(address(router));
        registry.setLeaseManager(address(leaseManager));

        vm.prank(host);
        nodeId = registry.registerNode{value: MIN_BOND}(
            "https://node-b.compute402.dev|Islamabad-RTX4090-Backup",
            "Compute402 ISB-4090",
            "ISB4090",
            MAX_SHARES,
            SHARE_PRICE_USDC,
            TARGET_VEST_USDC,
            NODE_HOURLY_RATE
        );

        (, address tokenAddr,) = registry.getNodeExecutionInfo(nodeId);
        revenueToken = NodeRevenueToken(payable(tokenAddr));
    }

    function _buyShares(address buyer, uint256 shareAmount) internal {
        uint256 cost = (shareAmount / 1e18) * SHARE_PRICE_USDC;
        usdc.mint(buyer, cost);
        vm.startPrank(buyer);
        usdc.approve(address(registry), cost);
        registry.buyShares(nodeId, shareAmount);
        vm.stopPrank();
    }

    function _createStandardLease(bytes32 leaseId, uint256 hoursCount, string memory workload) internal {
        uint256 totalCost = hoursCount * NODE_HOURLY_RATE;
        usdc.mint(renter, totalCost);
        vm.startPrank(renter);
        usdc.approve(address(leaseManager), totalCost);
        leaseManager.createLease(leaseId, nodeId, hoursCount, workload);
        vm.stopPrank();
    }

    function _signEIP3009(
        uint256 signerPk,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce
    ) internal view returns (uint8 v, bytes32 r, bytes32 s) {
        bytes32 structHash = keccak256(
            abi.encode(usdc.RECEIVE_WITH_AUTHORIZATION_TYPEHASH(), vm.addr(signerPk), to, value, validAfter, validBefore, nonce)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", usdc.DOMAIN_SEPARATOR(), structHash));
        return vm.sign(signerPk, digest);
    }

    function _signDeliveryAck(uint256 signerPk, bytes32 requestId, bytes32 responseHash, uint256 targetNodeId)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = router.hashDeliveryAck(requestId, responseHash, targetNodeId);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        return abi.encodePacked(r, s, v);
    }

    // -------------------------------------------------------------------------
    // 1. Full 4-Epoch Lease Lifecycle + 70/25/5 Split + Dividends + Vesting
    // -------------------------------------------------------------------------

    function test_Full4EpochLeaseCompletion_SplitsDividendsAndUnlocksVesting() public {
        // Investor buys 10 shares ($1.00 gross -> $0.02 IPO fee, $0.98 net locked in vesting vault)
        _buyShares(investor, 10e18);
        assertEq(registry.vestedAmount(nodeId), 0);

        bytes32 leaseId = keccak256("lease-pytorch-lora-1");
        _createStandardLease(leaseId, 1, "PyTorch LoRA Fine-Tune");

        ComputeLeaseManager.Lease memory l = leaseManager.getLease(leaseId);
        assertEq(l.nodeId, nodeId);
        assertEq(l.renter, renter);
        assertEq(l.totalEpochs, 4);
        assertEq(l.settledEpochs, 0);
        assertEq(l.pricePerEpoch, 100_000); // $0.10/epoch
        assertEq(l.totalLockedUsdc, 400_000); // $0.40/hr
        assertEq(uint256(l.status), uint256(ComputeLeaseManager.LeaseStatus.Active));

        uint256 treasuryBefore = usdc.balanceOf(treasury);

        // Settle all 4 epochs (each 10s -> 25% vesting jump per epoch!)
        for (uint256 i = 1; i <= 4; ++i) {
            vm.warp(block.timestamp + EPOCH_DURATION);
            bytes32 telemetryHash = keccak256(abi.encodePacked("cuda-telemetry-epoch-", i));
            vm.prank(host);
            leaseManager.settleEpoch(leaseId, telemetryHash);

            // Check 25% incremental vesting unlock per epoch
            uint256 expectedVested = (980_000 * i) / 4;
            assertEq(registry.vestedAmount(nodeId), expectedVested);
        }

        l = leaseManager.getLease(leaseId);
        assertEq(l.settledEpochs, 4);
        assertEq(uint256(l.status), uint256(ComputeLeaseManager.LeaseStatus.Completed));

        // 70% Host ($0.28), 25% Shareholders ($0.10), 5% Treasury ($0.02)
        assertEq(usdc.balanceOf(host), 280_000);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 20_000);
        assertEq(usdc.balanceOf(address(leaseManager)), 0);

        // O(1) shareholder dividend pool received exact $0.10 USDC
        (uint256 pendingUsdc, uint256 pendingAvax) = revenueToken.pendingDividends(investor);
        assertEq(pendingUsdc, 100_000);
        assertEq(pendingAvax, 0);

        vm.prank(investor);
        (uint256 claimedUsdc,) = revenueToken.claimDividends();
        assertEq(claimedUsdc, 100_000);
        assertEq(usdc.balanceOf(investor), 100_000);

        // Host claims 100% unlocked IPO vesting ($0.98 USDC)
        vm.prank(host);
        registry.claimVestedProceeds(nodeId);
        assertEq(usdc.balanceOf(host), 280_000 + 980_000);
    }

    // -------------------------------------------------------------------------
    // 2. Zero-Shareholder 95/0/5 Fallback
    // -------------------------------------------------------------------------

    function test_ZeroShareholderFallbackRoutes95PercentToHost() public {
        assertEq(revenueToken.totalSupply(), 0);
        bytes32 leaseId = keccak256("lease-no-shares");
        _createStandardLease(leaseId, 1, "JupyterLab CUDA");

        vm.warp(block.timestamp + EPOCH_DURATION);
        vm.prank(host);
        leaseManager.settleEpoch(leaseId, keccak256("telemetry-1"));

        // $0.10 epoch -> 95% host ($0.095), 0% shareholders, 5% treasury ($0.005)
        assertEq(usdc.balanceOf(host), 95_000);
        assertEq(usdc.balanceOf(treasury), 5_000);
        assertEq(usdc.balanceOf(address(revenueToken)), 0);
    }

    // -------------------------------------------------------------------------
    // 3. Premature settleEpoch Reverts
    // -------------------------------------------------------------------------

    function test_PrematureSettleEpochReverts() public {
        bytes32 leaseId = keccak256("lease-premature");
        _createStandardLease(leaseId, 1, "Whisper Batch");

        // 1 second before epochDuration elapses
        vm.warp(block.timestamp + EPOCH_DURATION - 1);
        vm.prank(host);
        vm.expectRevert(ComputeLeaseManager.EpochNotReady.selector);
        leaseManager.settleEpoch(leaseId, keccak256("early-telemetry"));

        // Exact epochDuration succeeds
        vm.warp(block.timestamp + 1);
        vm.prank(host);
        leaseManager.settleEpoch(leaseId, keccak256("ready-telemetry"));
        assertEq(leaseManager.getLease(leaseId).settledEpochs, 1);
    }

    // -------------------------------------------------------------------------
    // 4. Mid-Lease Power Cut (Load-Shedding) -> 75% Refund + Failure Strike
    // -------------------------------------------------------------------------

    function test_MidLeasePowerCut_Refunds75PercentAndRecordsFailure() public {
        _buyShares(investor, 10e18);
        bytes32 leaseId = keccak256("lease-load-shedding");
        _createStandardLease(leaseId, 1, "PyTorch LoRA Fine-Tune");

        // Epoch 1 settles cleanly (25% consumed = $0.10)
        vm.warp(block.timestamp + EPOCH_DURATION);
        vm.prank(host);
        leaseManager.settleEpoch(leaseId, keccak256("epoch-1-ok"));
        assertEq(registry.nodes(nodeId).consecutiveFailures, 0);

        // Power drops! Attempting terminateAndRefund right at epochDuration + heartbeatGrace reverts (must be strictly >)
        vm.warp(block.timestamp + EPOCH_DURATION + HEARTBEAT_GRACE);
        vm.prank(stranger);
        vm.expectRevert(ComputeLeaseManager.HeartbeatGraceNotElapsed.selector);
        leaseManager.terminateAndRefund(leaseId);

        // 1 second past grace window -> permissionless termination succeeds
        vm.warp(block.timestamp + 1);
        uint256 renterBefore = usdc.balanceOf(renter);

        vm.prank(stranger);
        leaseManager.terminateAndRefund(leaseId);

        // 3 unspent epochs (75% = $0.30 USDC) returned 100% to renter
        assertEq(usdc.balanceOf(renter) - renterBefore, 300_000);
        assertEq(usdc.balanceOf(address(leaseManager)), 0);
        assertEq(uint256(leaseManager.getLease(leaseId).status), uint256(ComputeLeaseManager.LeaseStatus.TerminatedRefunded));

        // Failure strike recorded on registry
        assertEq(registry.nodes(nodeId).consecutiveFailures, 1);

        // Cannot settle or terminate again
        vm.prank(host);
        vm.expectRevert(ComputeLeaseManager.LeaseNotActive.selector);
        leaseManager.settleEpoch(leaseId, keccak256("late-telemetry"));
    }

    // -------------------------------------------------------------------------
    // 5. Three Consecutive Missed Leases -> slashNode + clawbackUnvested
    // -------------------------------------------------------------------------

    function test_ThreeMissedLeasesTriggerSlashNodeAndClawback() public {
        _buyShares(investor, 10e18); // $0.98 net unvested USDC in vault

        for (uint256 i = 1; i <= 3; ++i) {
            bytes32 lid = keccak256(abi.encodePacked("missed-lease-", i));
            _createStandardLease(lid, 1, "Custom Docker");

            vm.warp(block.timestamp + EPOCH_DURATION + HEARTBEAT_GRACE + 1);
            vm.prank(renter);
            leaseManager.terminateAndRefund(lid);
            assertEq(registry.nodes(nodeId).consecutiveFailures, i);
        }

        // Permissionlessly slash 50% of 0.2 AVAX bond (0.1 AVAX: 90% = 0.09 AVAX to shareholders, 10% = 0.01 AVAX to treasury)
        uint256 treasuryAvaxBefore = treasury.balance;
        vm.prank(stranger);
        registry.slashNode(nodeId);

        NodeRegistryAndVault.NodeInfo memory info = registry.nodes(nodeId);
        assertTrue(info.isSlashed);
        assertFalse(info.isActive);
        assertEq(info.avaxBond, 0.1 ether);
        assertEq(treasury.balance - treasuryAvaxBefore, 0.01 ether);

        // Investor burns shares to claw back 100% unvested IPO ($0.98 USDC) + slashed AVAX (0.09 AVAX)
        uint256 invUsdcBefore = usdc.balanceOf(investor);
        uint256 invAvaxBefore = investor.balance;

        vm.prank(investor);
        registry.clawbackUnvested(nodeId, 10e18);

        assertEq(usdc.balanceOf(investor) - invUsdcBefore, 980_000);
        assertEq(investor.balance - invAvaxBefore, 0.09 ether);
        assertEq(revenueToken.totalSupply(), 0);
    }

    // -------------------------------------------------------------------------
    // 6. Voluntary cancelEarly -> Reclaims Unstarted Epochs with ZERO Host Penalty
    // -------------------------------------------------------------------------

    function test_VoluntaryCancelEarly_ReclaimsUnusedWithoutHostPenalty() public {
        _buyShares(investor, 10e18);
        bytes32 leaseId = keccak256("lease-early-stop");
        _createStandardLease(leaseId, 2, "PyTorch LoRA Fine-Tune"); // 8 epochs, $0.80 locked

        // Settle 2 epochs ($0.20 earned by protocol)
        for (uint256 i = 0; i < 2; ++i) {
            vm.warp(block.timestamp + EPOCH_DURATION);
            vm.prank(host);
            leaseManager.settleEpoch(leaseId, keccak256(abi.encodePacked("e-", i)));
        }

        // Stranger cannot cancel renter's lease
        vm.prank(stranger);
        vm.expectRevert(ComputeLeaseManager.Unauthorized.selector);
        leaseManager.cancelEarly(leaseId);

        // Renter stops training early and reclaims 6 unstarted epochs ($0.60 USDC)
        uint256 renterBefore = usdc.balanceOf(renter);
        vm.prank(renter);
        leaseManager.cancelEarly(leaseId);

        assertEq(usdc.balanceOf(renter) - renterBefore, 600_000);
        assertEq(usdc.balanceOf(address(leaseManager)), 0);
        assertEq(uint256(leaseManager.getLease(leaseId).status), uint256(ComputeLeaseManager.LeaseStatus.TerminatedRefunded));

        // ZERO penalty on host
        assertEq(registry.nodes(nodeId).consecutiveFailures, 0);
        assertTrue(registry.nodes(nodeId).isActive);
    }

    // -------------------------------------------------------------------------
    // 7. Dual-Yield Accounting: Both x402 Inference AND Hourly Lease Feed Same Pool
    // -------------------------------------------------------------------------

    function test_DualYield_BothX402AndHourlyLeaseFeedSameRevenueTokenAndVesting() public {
        _buyShares(investor, 10e18);

        // Stream A (Primary): 1 settled GPU lease epoch ($0.10 USDC -> $0.025 shareholder dividends)
        bytes32 leaseId = keccak256("dual-yield-lease");
        _createStandardLease(leaseId, 1, "JupyterLab CUDA");
        vm.warp(block.timestamp + EPOCH_DURATION);
        vm.prank(host);
        leaseManager.settleEpoch(leaseId, keccak256("lease-epoch-1"));

        // Stream B (Secondary): 1 settled x402 pay-per-prompt inference ($0.002 USDC -> $0.0005 shareholder dividends)
        bytes32 reqId = keccak256("dual-yield-x402");
        bytes32 respHash = keccak256("llama3-response");
        usdc.mint(renter, 2_000);
        vm.startPrank(renter);
        usdc.approve(address(router), 2_000);
        router.lockEscrow(reqId, nodeId, 2_000);
        vm.stopPrank();

        bytes memory ackSig = _signDeliveryAck(renterPk, reqId, respHash, nodeId);
        router.capturePayment(reqId, respHash, ackSig);

        // Both streams combined in the exact same NodeRevenueToken dividend pool!
        (uint256 pendingUsdc,) = revenueToken.pendingDividends(investor);
        assertEq(pendingUsdc, 25_000 + 500); // $0.0255 USDC

        // Both streams combined in NodeRegistryAndVault cumulative revenue & completedInferences!
        NodeRegistryAndVault.NodeInfo memory info = registry.nodes(nodeId);
        assertEq(info.totalProtocolRevenue, 100_000 + 2_000);
        assertEq(info.completedInferences, 2);

        vm.prank(investor);
        (uint256 claimed,) = revenueToken.claimDividends();
        assertEq(claimed, 25_500);
    }

    // -------------------------------------------------------------------------
    // 8. Gasless EIP-3009 createLeaseWithAuthorization
    // -------------------------------------------------------------------------

    function test_GaslessEIP3009CreateLeaseWithAuthorization() public {
        bytes32 leaseId = keccak256("gasless-lease-1");
        uint256 totalCost = NODE_HOURLY_RATE; // 1 hr = $0.40
        usdc.mint(renter, totalCost);

        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("eip3009-lease-nonce-1");

        (uint8 v, bytes32 r, bytes32 s) =
            _signEIP3009(renterPk, address(leaseManager), totalCost, validAfter, validBefore, nonce);

        // Relayer submits tx on behalf of renter
        vm.prank(stranger);
        leaseManager.createLeaseWithAuthorization(
            leaseId, nodeId, 1, "PyTorch LoRA Fine-Tune", renter, validAfter, validBefore, nonce, v, r, s
        );

        ComputeLeaseManager.Lease memory l = leaseManager.getLease(leaseId);
        assertEq(l.renter, renter);
        assertEq(l.totalLockedUsdc, totalCost);
        assertEq(usdc.balanceOf(address(leaseManager)), totalCost);
    }

    // -------------------------------------------------------------------------
    // 9. Authorized Operator / Relayer Settlement & Access Control
    // -------------------------------------------------------------------------

    function test_AuthorizedOperatorCanSettleEpoch_UnauthorizedReverts() public {
        bytes32 leaseId = keccak256("lease-operator");
        _createStandardLease(leaseId, 1, "JupyterLab CUDA");
        vm.warp(block.timestamp + EPOCH_DURATION);

        // Unauthorized stranger reverts
        vm.prank(stranger);
        vm.expectRevert(ComputeLeaseManager.Unauthorized.selector);
        leaseManager.settleEpoch(leaseId, keccak256("t1"));

        // Owner authorizes operator
        leaseManager.setAuthorizedOperator(operator, true);
        vm.prank(operator);
        leaseManager.settleEpoch(leaseId, keccak256("t1"));
        assertEq(leaseManager.getLease(leaseId).settledEpochs, 1);

        // Revoking operator blocks next settlement
        leaseManager.setAuthorizedOperator(operator, false);
        vm.warp(block.timestamp + EPOCH_DURATION);
        vm.prank(operator);
        vm.expectRevert(ComputeLeaseManager.Unauthorized.selector);
        leaseManager.settleEpoch(leaseId, keccak256("t2"));
    }

    // -------------------------------------------------------------------------
    // 10. Hourly Rate Configuration & Zero-Rate Guard
    // -------------------------------------------------------------------------

    function test_HourlyRateConfigurationAndZeroRateRevert() public {
        // Register node via 6-arg overload (hourlyRate defaults to 0)
        vm.prank(host);
        uint256 zeroRateNodeId = registry.registerNode{value: MIN_BOND}(
            "https://node-zero.compute402.dev|ZeroRate", "ZeroRate", "ZR", MAX_SHARES, SHARE_PRICE_USDC, TARGET_VEST_USDC
        );
        assertEq(registry.getHourlyRate(zeroRateNodeId), 0);

        // Creating lease on zero-rate node reverts
        vm.prank(renter);
        vm.expectRevert(ComputeLeaseManager.HourlyRateNotSet.selector);
        leaseManager.createLease(keccak256("zero-rate-lease"), zeroRateNodeId, 1, "Custom Docker");

        // Non-host cannot set hourly rate
        vm.prank(stranger);
        vm.expectRevert(NodeRegistryAndVault.Unauthorized.selector);
        registry.setHourlyRate(zeroRateNodeId, 250_000);

        // Host sets hourly rate -> lease creation now succeeds
        vm.prank(host);
        registry.setHourlyRate(zeroRateNodeId, 250_000);
        assertEq(registry.getHourlyRate(zeroRateNodeId), 250_000);

        usdc.mint(renter, 250_000);
        vm.startPrank(renter);
        usdc.approve(address(leaseManager), 250_000);
        leaseManager.createLease(keccak256("updated-rate-lease"), zeroRateNodeId, 1, "Custom Docker");
        vm.stopPrank();
        assertEq(leaseManager.getLease(keccak256("updated-rate-lease")).pricePerEpoch, 62_500);
    }

    // -------------------------------------------------------------------------
    // 11. Input Validation, Duplicate Lease ID & Inactive Node Guards
    // -------------------------------------------------------------------------

    function test_ValidationGuardsAndSlashedNodeRejection() public {
        vm.startPrank(renter);
        vm.expectRevert(ComputeLeaseManager.InvalidLeaseId.selector);
        leaseManager.createLease(bytes32(0), nodeId, 1, "JupyterLab CUDA");

        vm.expectRevert(ComputeLeaseManager.InvalidHoursCount.selector);
        leaseManager.createLease(keccak256("zero-hrs"), nodeId, 0, "JupyterLab CUDA");

        vm.expectRevert(ComputeLeaseManager.InvalidHoursCount.selector);
        leaseManager.createLease(keccak256("too-many-hrs"), nodeId, 169, "JupyterLab CUDA");

        vm.expectRevert(ComputeLeaseManager.EmptyWorkloadType.selector);
        leaseManager.createLease(keccak256("empty-wl"), nodeId, 1, "");

        vm.expectRevert(ComputeLeaseManager.NodeNotFound.selector);
        leaseManager.createLease(keccak256("bad-node"), 999, 1, "JupyterLab CUDA");
        vm.stopPrank();

        bytes32 dupId = keccak256("dup-lease");
        _createStandardLease(dupId, 1, "JupyterLab CUDA");
        vm.prank(renter);
        vm.expectRevert(ComputeLeaseManager.LeaseAlreadyExists.selector);
        leaseManager.createLease(dupId, nodeId, 1, "JupyterLab CUDA");

        // Empty telemetryHash reverts
        vm.warp(block.timestamp + EPOCH_DURATION);
        vm.prank(host);
        vm.expectRevert(ComputeLeaseManager.EmptyTelemetryHash.selector);
        leaseManager.settleEpoch(dupId, bytes32(0));
    }

    // -------------------------------------------------------------------------
    // 12. Admin Bounds, One-Time setLeaseManager & Access Control
    // -------------------------------------------------------------------------

    function test_AdminBoundsAndOneTimeLeaseManagerBinding() public {
        // Cannot rebind leaseManager on registry
        vm.expectRevert(NodeRegistryAndVault.LeaseManagerAlreadySet.selector);
        registry.setLeaseManager(makeAddr("newLeaseManager"));

        // Non-owner cannot adjust epochDuration / heartbeatGrace / treasury
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        leaseManager.setEpochDuration(60);

        vm.expectRevert(ComputeLeaseManager.InvalidEpochDuration.selector);
        leaseManager.setEpochDuration(4);

        vm.expectRevert(ComputeLeaseManager.InvalidEpochDuration.selector);
        leaseManager.setEpochDuration(3_601);

        vm.expectRevert(ComputeLeaseManager.InvalidHeartbeatGrace.selector);
        leaseManager.setHeartbeatGrace(0);

        vm.expectRevert(ComputeLeaseManager.InvalidHeartbeatGrace.selector);
        leaseManager.setHeartbeatGrace(901);

        // Valid mainnet config (15m epochs = 900s, 3m grace = 180s)
        leaseManager.setEpochDuration(900);
        leaseManager.setHeartbeatGrace(180);
        assertEq(leaseManager.epochDuration(), 900);
        assertEq(leaseManager.heartbeatGrace(), 180);
    }

    // -------------------------------------------------------------------------
    // 13. Fuzz Test: Exact Zero-Dust USDC Conservation Across All Splits & Outcomes
    // -------------------------------------------------------------------------

    function testFuzz_ZeroDustConservationAcrossSettlementAndRefund(
        uint256 hourlyRate,
        uint256 hoursCount,
        uint256 settledCount,
        bool withShareholders
    ) public {
        hourlyRate = bound(hourlyRate, 4, 10_000_000); // up to $10/hr
        hoursCount = bound(hoursCount, 1, 4);
        uint256 totalEpochs = hoursCount * 4;
        settledCount = bound(settledCount, 0, totalEpochs);

        if (withShareholders) {
            _buyShares(investor, 10e18);
        }

        vm.prank(host);
        registry.setHourlyRate(nodeId, hourlyRate);

        uint256 pricePerEpoch = hourlyRate / 4;
        uint256 totalCost = pricePerEpoch * totalEpochs;

        bytes32 leaseId = keccak256(abi.encodePacked("fuzz-lease", hourlyRate, hoursCount, settledCount));
        usdc.mint(renter, totalCost);
        vm.startPrank(renter);
        usdc.approve(address(leaseManager), totalCost);
        leaseManager.createLease(leaseId, nodeId, hoursCount, "Fuzz Workload");
        vm.stopPrank();

        uint256 hostBefore = usdc.balanceOf(host);
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 tokenBefore = usdc.balanceOf(address(revenueToken));
        uint256 renterBefore = usdc.balanceOf(renter);

        for (uint256 i = 0; i < settledCount; ++i) {
            vm.warp(block.timestamp + EPOCH_DURATION);
            vm.prank(host);
            leaseManager.settleEpoch(leaseId, keccak256(abi.encodePacked("fuzz-t-", i)));
        }

        if (settledCount < totalEpochs) {
            vm.warp(block.timestamp + EPOCH_DURATION + HEARTBEAT_GRACE + 1);
            leaseManager.terminateAndRefund(leaseId);
        }

        // Zero dust left in leaseManager, exact 100% conservation across host + treasury + token + renter
        assertEq(usdc.balanceOf(address(leaseManager)), 0);
        uint256 totalDistributed = (usdc.balanceOf(host) - hostBefore) + (usdc.balanceOf(treasury) - treasuryBefore)
            + (usdc.balanceOf(address(revenueToken)) - tokenBefore) + (usdc.balanceOf(renter) - renterBefore);
        assertEq(totalDistributed, totalCost);
    }
}
