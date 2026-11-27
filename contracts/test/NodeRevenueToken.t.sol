// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {NodeRevenueToken} from "../src/NodeRevenueToken.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";

/// @dev Malicious share holder that attempts to re-enter `claimDividends()` during native AVAX payout.
contract ReentrantClaimer {
    NodeRevenueToken public immutable token;
    bool public swallowRevert;
    bool public attemptedReentry;
    bytes4 public capturedErrorSelector;

    constructor(NodeRevenueToken token_, bool swallowRevert_) {
        token = token_;
        swallowRevert = swallowRevert_;
    }

    function claim() external returns (uint256 usdcAmount, uint256 avaxAmount) {
        return token.claimDividends();
    }

    receive() external payable {
        if (!attemptedReentry) {
            attemptedReentry = true;
            if (swallowRevert) {
                try token.claimDividends() {}
                catch (bytes memory reason) {
                    if (reason.length >= 4) {
                        capturedErrorSelector = bytes4(reason);
                    }
                }
            } else {
                token.claimDividends();
            }
        }
    }
}

/// @title NodeRevenueTokenTest
/// @notice Unit and fuzz test suite for `NodeRevenueToken`'s O(1) dual-asset dividend accumulator.
contract NodeRevenueTokenTest is Test {
    MockUSDC internal usdc;
    NodeRevenueToken internal token;

    address internal registry;
    address internal router;
    address internal alice;
    address internal bob;
    address internal stranger;

    uint256 internal constant NODE_ID = 1;

    function setUp() public {
        registry = makeAddr("registry");
        router = makeAddr("router");
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        stranger = makeAddr("stranger");

        usdc = new MockUSDC();
        token = new NodeRevenueToken("Compute402 Node #1 Revenue", "C402-N1", NODE_ID, registry, router, address(usdc));
    }

    function _mintShares(address to, uint256 amount) internal {
        vm.prank(registry);
        token.mint(to, amount);
    }

    function _distributeUsdc(uint256 amount) internal {
        usdc.mint(router, amount);
        vm.startPrank(router);
        usdc.approve(address(token), amount);
        token.distributeUsdcRevenue(amount);
        vm.stopPrank();
    }

    function _distributeAvax(uint256 amount) internal {
        vm.deal(registry, registry.balance + amount);
        vm.prank(registry);
        token.distributeSlashedAvax{value: amount}();
    }

    // -------------------------------------------------------------------------
    // 1. Access Control & Guards
    // -------------------------------------------------------------------------

    function test_ConstructorZeroAddressReverts() public {
        vm.expectRevert(NodeRevenueToken.ZeroAddress.selector);
        new NodeRevenueToken("N", "S", 1, address(0), router, address(usdc));

        vm.expectRevert(NodeRevenueToken.ZeroAddress.selector);
        new NodeRevenueToken("N", "S", 1, registry, address(0), address(usdc));

        vm.expectRevert(NodeRevenueToken.ZeroAddress.selector);
        new NodeRevenueToken("N", "S", 1, registry, router, address(0));
    }

    function test_AccessControl() public {
        // Non-registry cannot call mint
        vm.prank(stranger);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.mint(alice, 100e18);

        vm.prank(router);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.mint(alice, 100e18);

        // Mint initial shares so supply > 0
        _mintShares(alice, 100e18);

        // Non-registry cannot call distributeSlashedAvax
        vm.deal(stranger, 1 ether);
        vm.prank(stranger);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.distributeSlashedAvax{value: 1 ether}();

        vm.deal(router, 1 ether);
        vm.prank(router);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.distributeSlashedAvax{value: 1 ether}();

        // Non-registry cannot call burnForClawback
        vm.prank(stranger);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.burnForClawback(alice, 50e18);

        vm.prank(router);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.burnForClawback(alice, 50e18);

        // Non-router cannot call distributeUsdcRevenue
        usdc.mint(stranger, 1_000_000);
        vm.startPrank(stranger);
        usdc.approve(address(token), 1_000_000);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.distributeUsdcRevenue(1_000_000);
        vm.stopPrank();

        usdc.mint(registry, 1_000_000);
        vm.startPrank(registry);
        usdc.approve(address(token), 1_000_000);
        vm.expectRevert(NodeRevenueToken.Unauthorized.selector);
        token.distributeUsdcRevenue(1_000_000);
        vm.stopPrank();

        // Direct AVAX transfer reverts DirectAvaxNotAllowed
        vm.deal(stranger, 1 ether);
        vm.prank(stranger);
        (bool ok, bytes memory err) = address(token).call{value: 0.1 ether}("");
        assertFalse(ok);
        assertEq(bytes4(err), NodeRevenueToken.DirectAvaxNotAllowed.selector);
    }

    function test_ZeroAmountAndNothingToClaimReverts() public {
        vm.prank(registry);
        vm.expectRevert(NodeRevenueToken.ZeroAmount.selector);
        token.mint(alice, 0);

        _mintShares(alice, 100e18);

        vm.prank(router);
        vm.expectRevert(NodeRevenueToken.ZeroAmount.selector);
        token.distributeUsdcRevenue(0);

        vm.prank(registry);
        vm.expectRevert(NodeRevenueToken.ZeroAmount.selector);
        token.distributeSlashedAvax{value: 0}();

        vm.prank(registry);
        vm.expectRevert(NodeRevenueToken.ZeroAmount.selector);
        token.burnForClawback(alice, 0);

        vm.prank(alice);
        vm.expectRevert(NodeRevenueToken.NothingToClaim.selector);
        token.claimDividends();
    }

    // -------------------------------------------------------------------------
    // 2. Zero-Supply Guards
    // -------------------------------------------------------------------------

    function test_ZeroSupplyGuards() public {
        assertEq(token.totalSupply(), 0);

        usdc.mint(router, 100_000);
        vm.startPrank(router);
        usdc.approve(address(token), 100_000);
        vm.expectRevert(NodeRevenueToken.NoSharesMinted.selector);
        token.distributeUsdcRevenue(100_000);
        vm.stopPrank();

        vm.deal(registry, 1 ether);
        vm.prank(registry);
        vm.expectRevert(NodeRevenueToken.NoSharesMinted.selector);
        token.distributeSlashedAvax{value: 1 ether}();
    }

    // -------------------------------------------------------------------------
    // 3. Pro-Rata Split Accuracy
    // -------------------------------------------------------------------------

    function test_ProRataSplitAccuracy() public {
        _mintShares(alice, 750e18);
        _mintShares(bob, 250e18);

        _distributeUsdc(100_000); // $0.10 USDC
        _distributeAvax(1 ether);

        (uint256 alicePendingUsdc, uint256 alicePendingAvax) = token.pendingDividends(alice);
        (uint256 bobPendingUsdc, uint256 bobPendingAvax) = token.pendingDividends(bob);

        assertEq(alicePendingUsdc, 75_000);
        assertEq(alicePendingAvax, 0.75 ether);
        assertEq(bobPendingUsdc, 25_000);
        assertEq(bobPendingAvax, 0.25 ether);

        vm.prank(alice);
        (uint256 aliceUsdc, uint256 aliceAvax) = token.claimDividends();
        assertEq(aliceUsdc, 75_000);
        assertEq(aliceAvax, 0.75 ether);
        assertEq(usdc.balanceOf(alice), 75_000);
        assertEq(alice.balance, 0.75 ether);

        vm.prank(bob);
        (uint256 bobUsdc, uint256 bobAvax) = token.claimDividends();
        assertEq(bobUsdc, 25_000);
        assertEq(bobAvax, 0.25 ether);
        assertEq(usdc.balanceOf(bob), 25_000);
        assertEq(bob.balance, 0.25 ether);

        // Second claim reverts with NothingToClaim
        vm.prank(alice);
        vm.expectRevert(NodeRevenueToken.NothingToClaim.selector);
        token.claimDividends();
    }

    // -------------------------------------------------------------------------
    // 4. Micro-Payment Precision (Zero Dust Loss)
    // -------------------------------------------------------------------------

    function test_MicroPaymentPrecision_ZeroDustLoss() public {
        _mintShares(alice, 5_000e18);
        _mintShares(bob, 5_000e18);
        assertEq(token.totalSupply(), 10_000e18);

        for (uint256 i = 0; i < 100; ++i) {
            _distributeUsdc(500); // $0.0005 USDC each
        }

        vm.prank(alice);
        (uint256 aliceUsdc,) = token.claimDividends();
        vm.prank(bob);
        (uint256 bobUsdc,) = token.claimDividends();

        assertEq(aliceUsdc, 25_000);
        assertEq(bobUsdc, 25_000);
        assertEq(usdc.balanceOf(alice), 25_000);
        assertEq(usdc.balanceOf(bob), 25_000);
        assertEq(usdc.balanceOf(address(token)), 0);
    }

    // -------------------------------------------------------------------------
    // 5. Mid-Stream Share Transfer Fairness
    // -------------------------------------------------------------------------

    function test_MidStreamShareTransferFairness() public {
        _mintShares(alice, 1_000e18);

        // $1.00 USDC distributed while Alice owns 100%
        _distributeUsdc(1_000_000);

        // Alice transfers 50% to Bob
        vm.prank(alice);
        assertTrue(token.transfer(bob, 500e18));

        // Bob must have 0 retroactive rewards immediately after transfer
        (uint256 bobPendingImmediately,) = token.pendingDividends(bob);
        assertEq(bobPendingImmediately, 0);

        // Another $1.00 USDC distributed while Alice and Bob hold 50/50
        _distributeUsdc(1_000_000);

        vm.prank(alice);
        (uint256 aliceUsdc,) = token.claimDividends();
        vm.prank(bob);
        (uint256 bobUsdc,) = token.claimDividends();

        assertEq(aliceUsdc, 1_500_000); // $1.50
        assertEq(bobUsdc, 500_000); // $0.50
    }

    // -------------------------------------------------------------------------
    // 6. Late Mint Fairness
    // -------------------------------------------------------------------------

    function test_LateMintFairness() public {
        _mintShares(alice, 100e18);

        // $1.00 USDC distributed while Alice holds 100 shares
        _distributeUsdc(1_000_000);

        // Bob mints 100 new shares
        _mintShares(bob, 100e18);

        // Bob must have 0 retroactive rewards immediately after mint
        (uint256 bobPendingImmediately,) = token.pendingDividends(bob);
        assertEq(bobPendingImmediately, 0);

        // Another $1.00 USDC distributed across 200 total shares
        _distributeUsdc(1_000_000);

        vm.prank(alice);
        (uint256 aliceUsdc,) = token.claimDividends();
        vm.prank(bob);
        (uint256 bobUsdc,) = token.claimDividends();

        assertEq(aliceUsdc, 1_500_000); // $1.50
        assertEq(bobUsdc, 500_000); // $0.50
    }

    // -------------------------------------------------------------------------
    // 7. Self-Transfer Exploit Defense
    // -------------------------------------------------------------------------

    function test_SelfTransferExploitDefense() public {
        uint256 bal = 1_000e18;
        _mintShares(alice, bal);

        _distributeUsdc(1_000_000);
        _distributeAvax(1 ether);

        vm.startPrank(alice);
        for (uint256 i = 0; i < 5; ++i) {
            assertTrue(token.transfer(alice, bal));
        }
        vm.stopPrank();

        (uint256 pendingUsdc, uint256 pendingAvax) = token.pendingDividends(alice);
        assertEq(pendingUsdc, 1_000_000);
        assertEq(pendingAvax, 1 ether);

        vm.prank(alice);
        (uint256 claimedUsdc, uint256 claimedAvax) = token.claimDividends();
        assertEq(claimedUsdc, 1_000_000);
        assertEq(claimedAvax, 1 ether);
    }

    // -------------------------------------------------------------------------
    // 8. Clawback Burn Settlement
    // -------------------------------------------------------------------------

    function test_ClawbackBurnSettlement() public {
        _mintShares(alice, 1_000e18);
        _mintShares(bob, 1_000e18);

        // Both hold 50%: Alice accrues $0.50 USDC + 0.5 AVAX
        _distributeUsdc(1_000_000);
        _distributeAvax(1 ether);

        // Registry burns half of Alice's shares (500e18) for clawback
        vm.prank(registry);
        (uint256 usdcPaid, uint256 avaxPaid) = token.burnForClawback(alice, 500e18);

        assertEq(token.balanceOf(alice), 500e18);
        assertEq(token.totalSupply(), 1_500e18);
        assertEq(usdcPaid, 500_000);
        assertEq(avaxPaid, 0.5 ether);
        assertEq(usdc.balanceOf(alice), 500_000);
        assertEq(alice.balance, 0.5 ether);

        // Immediately after clawback burn, Alice has 0 pending
        (uint256 alicePendingUsdc, uint256 alicePendingAvax) = token.pendingDividends(alice);
        assertEq(alicePendingUsdc, 0);
        assertEq(alicePendingAvax, 0);

        // Future distributions credit Alice's remaining 500/1500 (1/3) and Bob's 1000/1500 (2/3)
        _distributeUsdc(300_000);
        _distributeAvax(0.3 ether);

        vm.prank(alice);
        (uint256 aliceFutureUsdc, uint256 aliceFutureAvax) = token.claimDividends();
        assertEq(aliceFutureUsdc, 100_000);
        assertEq(aliceFutureAvax, 0.1 ether);

        vm.prank(bob);
        (uint256 bobTotalUsdc, uint256 bobTotalAvax) = token.claimDividends();
        assertEq(bobTotalUsdc, 700_000); // 500_000 + 200_000
        assertEq(bobTotalAvax, 0.7 ether); // 0.5 + 0.2
    }

    function test_ClawbackBurnSucceedsWhenPendingIsZero() public {
        _mintShares(alice, 1_000e18);

        vm.prank(registry);
        (uint256 usdcPaid, uint256 avaxPaid) = token.burnForClawback(alice, 400e18);

        assertEq(usdcPaid, 0);
        assertEq(avaxPaid, 0);
        assertEq(token.balanceOf(alice), 600e18);
    }

    // -------------------------------------------------------------------------
    // 9. Reentrancy Attack Test
    // -------------------------------------------------------------------------

    function test_ReentrancyAttack_PropagatesAsAvaxTransferFailed() public {
        ReentrantClaimer attacker = new ReentrantClaimer(token, false);
        _mintShares(address(attacker), 500e18);
        _mintShares(bob, 500e18);

        _distributeUsdc(1_000_000);
        _distributeAvax(2 ether);

        // Uncaught re-entry reverts with ReentrancyGuardReentrantCall inside receive(),
        // causing the low-level AVAX call to fail with AvaxTransferFailed.
        vm.expectRevert(NodeRevenueToken.AvaxTransferFailed.selector);
        attacker.claim();

        // State rolled back cleanly; Bob's funds remain intact
        assertEq(address(attacker).balance, 0);
        assertEq(address(token).balance, 2 ether);
    }

    function test_ReentrancyAttack_BlockedByReentrancyGuard() public {
        ReentrantClaimer attacker = new ReentrantClaimer(token, true);
        _mintShares(address(attacker), 500e18);
        _mintShares(bob, 500e18);

        _distributeUsdc(1_000_000);
        _distributeAvax(2 ether);

        (uint256 claimedUsdc, uint256 claimedAvax) = attacker.claim();

        assertTrue(attacker.attemptedReentry());
        assertEq(attacker.capturedErrorSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        assertEq(claimedUsdc, 500_000);
        assertEq(claimedAvax, 1 ether);
        assertEq(address(attacker).balance, 1 ether);
        assertEq(address(token).balance, 1 ether);
    }

    // -------------------------------------------------------------------------
    // 10. Fuzz Test: Dual-Asset Solvency & Fairness
    // -------------------------------------------------------------------------

    function _assertSolvency() internal view {
        (uint256 pUsdcA, uint256 pAvaxA) = token.pendingDividends(alice);
        (uint256 pUsdcB, uint256 pAvaxB) = token.pendingDividends(bob);
        assertGe(usdc.balanceOf(address(token)), pUsdcA + pUsdcB);
        assertGe(address(token).balance, pAvaxA + pAvaxB);
    }

    function _claimIfPositive(address user) internal returns (uint256 claimedUsdc, uint256 claimedAvax) {
        (uint256 pUsdc, uint256 pAvax) = token.pendingDividends(user);
        if (pUsdc > 0 || pAvax > 0) {
            vm.prank(user);
            (claimedUsdc, claimedAvax) = token.claimDividends();
        }
    }

    function testFuzz_DualAssetSolvencyAndFairness(
        uint256 aliceShares,
        uint256 bobShares,
        uint256 usdcDist1,
        uint256 usdcDist2,
        uint256 avaxDist1,
        uint256 avaxDist2,
        uint256 transferBps
    ) public {
        aliceShares = bound(aliceShares, 1e18, 100_000e18);
        bobShares = bound(bobShares, 1e18, 100_000e18);
        usdcDist1 = bound(usdcDist1, 1, 500_000e6);
        usdcDist2 = bound(usdcDist2, 1, 500_000e6);
        avaxDist1 = bound(avaxDist1, 1e12, 50 ether);
        avaxDist2 = bound(avaxDist2, 1e12, 50 ether);
        transferBps = bound(transferBps, 0, 10_000);

        _mintShares(alice, aliceShares);
        _mintShares(bob, bobShares);

        // Phase 1 distributions + solvency check
        _distributeUsdc(usdcDist1);
        _distributeAvax(avaxDist1);
        _assertSolvency();

        // Mid-stream transfer from Alice to Bob (0..100%)
        {
            uint256 transferAmount = (aliceShares * transferBps) / 10_000;
            if (transferAmount > 0) {
                vm.prank(alice);
                assertTrue(token.transfer(bob, transferAmount));
            }
        }

        // Phase 2 distributions + solvency check
        _distributeUsdc(usdcDist2);
        _distributeAvax(avaxDist2);
        _assertSolvency();

        (uint256 usdcA, uint256 avaxA) = _claimIfPositive(alice);
        (uint256 usdcB, uint256 avaxB) = _claimIfPositive(bob);

        uint256 totalUsdcDistributed = usdcDist1 + usdcDist2;
        uint256 totalAvaxDistributed = avaxDist1 + avaxDist2;
        uint256 totalUsdcClaimed = usdcA + usdcB;
        uint256 totalAvaxClaimed = avaxA + avaxB;

        // Solvency: total claimed never exceeds total distributed
        assertLe(totalUsdcClaimed, totalUsdcDistributed);
        assertLe(totalAvaxClaimed, totalAvaxDistributed);

        // Precision: rounding dust is at most 2 wei total across both users
        assertLe(totalUsdcDistributed - totalUsdcClaimed, 2);
        assertLe(totalAvaxDistributed - totalAvaxClaimed, 2);

        // Remaining contract balance equals exact rounding dust
        assertEq(usdc.balanceOf(address(token)), totalUsdcDistributed - totalUsdcClaimed);
        assertEq(address(token).balance, totalAvaxDistributed - totalAvaxClaimed);
    }
}
