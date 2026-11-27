// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {NodeRevenueToken} from "../src/NodeRevenueToken.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";

/// @dev Malicious investor that attempts to re-enter `clawbackUnvested` during the slashed AVAX payout callback.
contract ReentrantClawbackAttacker {
    NodeRegistryAndVault public immutable vault;
    uint256 public immutable nodeId;
    bool public attemptedReentry;
    bytes4 public capturedErrorSelector;

    constructor(NodeRegistryAndVault vault_, uint256 nodeId_) {
        vault = vault_;
        nodeId = nodeId_;
    }

    function buy(MockUSDC usdc, uint256 shareAmount, uint256 grossUsdc) external {
        usdc.approve(address(vault), grossUsdc);
        vault.buyShares(nodeId, shareAmount);
    }

    function attackClawback(uint256 shareAmount) external {
        vault.clawbackUnvested(nodeId, shareAmount);
    }

    receive() external payable {
        if (!attemptedReentry) {
            attemptedReentry = true;
            try vault.clawbackUnvested(nodeId, 1e18) {}
            catch (bytes memory reason) {
                if (reason.length >= 4) {
                    capturedErrorSelector = bytes4(reason);
                }
            }
        }
    }
}

/// @dev Treasury contract that rejects AVAX to verify `AvaxTransferFailed()` handling.
contract RejectingTreasury {
    receive() external payable {
        revert("NO_AVAX");
    }
}

/// @title NodeRegistryAndVaultTest
/// @notice Full security, lifecycle, and solvency fuzz test suite for `NodeRegistryAndVault`.
contract NodeRegistryAndVaultTest is Test {
    MockUSDC internal usdc;
    NodeRegistryAndVault internal vault;

    address internal owner;
    address internal treasury;
    address internal router;
    address internal host;
    address internal alice;
    address internal bob;
    address internal charlie;
    address internal stranger;

    uint256 internal constant MIN_BOND = 0.2 ether;
    uint256 internal constant MAX_SHARES = 100e18;
    uint256 internal constant SHARE_PRICE_USDC = 10e6; // $10 per 1e18 whole share
    uint256 internal constant TARGET_REVENUE_USDC = 400e6; // $400 protocol revenue for 100% vest
    string internal constant METADATA_URI = "ipfs://QmCompute402Node1Specs";

    function setUp() public {
        owner = address(this);
        treasury = makeAddr("treasury");
        router = makeAddr("router");
        host = makeAddr("host");
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        charlie = makeAddr("charlie");
        stranger = makeAddr("stranger");

        vm.deal(host, 100 ether);
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
        vm.deal(charlie, 10 ether);
        vm.deal(stranger, 10 ether);

        usdc = new MockUSDC();
        vault = new NodeRegistryAndVault(address(usdc), treasury, MIN_BOND);
    }

    /*//////////////////////////////////////////////////////////////
                            INTERNAL HELPERS
    //////////////////////////////////////////////////////////////*/

    function _bindRouter() internal {
        vault.setRouter(router);
    }

    function _registerDefaultNode() internal returns (uint256 nodeId) {
        vm.prank(host);
        nodeId = vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );
    }

    function _fundAndBuyShares(address investor, uint256 nodeId, uint256 shareAmount) internal returns (uint256 gross) {
        NodeRegistryAndVault.NodeInfo memory info = vault.getNode(nodeId);
        gross = (shareAmount / 1e18) * info.sharePriceUsdc;
        usdc.mint(investor, gross);
        vm.startPrank(investor);
        usdc.approve(address(vault), gross);
        vault.buyShares(nodeId, shareAmount);
        vm.stopPrank();
    }

    function _triggerThreeFailures(uint256 nodeId) internal {
        vm.startPrank(router);
        vault.recordFailure(nodeId);
        vault.recordFailure(nodeId);
        vault.recordFailure(nodeId);
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
              1. REGISTRATION, CONSTRUCTOR & ROUTER BINDING
    //////////////////////////////////////////////////////////////*/

    function test_ConstructorAndAdminGuards() public {
        vm.expectRevert(NodeRegistryAndVault.ZeroAddress.selector);
        new NodeRegistryAndVault(address(0), treasury, MIN_BOND);

        vm.expectRevert(NodeRegistryAndVault.ZeroAddress.selector);
        new NodeRegistryAndVault(address(usdc), address(0), MIN_BOND);

        vm.expectRevert(NodeRegistryAndVault.ZeroAmount.selector);
        new NodeRegistryAndVault(address(usdc), treasury, 0);

        // Non-owner cannot invoke admin setters
        vm.startPrank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.setRouter(router);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.setMinBond(0.5 ether);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        vault.setTreasury(stranger);
        vm.stopPrank();

        // Owner zero-checks on admin setters
        vm.expectRevert(NodeRegistryAndVault.ZeroAddress.selector);
        vault.setRouter(address(0));

        vm.expectRevert(NodeRegistryAndVault.ZeroAmount.selector);
        vault.setMinBond(0);

        vm.expectRevert(NodeRegistryAndVault.ZeroAddress.selector);
        vault.setTreasury(address(0));

        vault.setMinBond(0.3 ether);
        assertEq(vault.minBond(), 0.3 ether);

        address newTreasury = makeAddr("newTreasury");
        vault.setTreasury(newTreasury);
        assertEq(vault.treasury(), newTreasury);
    }

    function test_RegistrationAndOneTimeRouterBinding() public {
        // 1. registerNode reverts before setRouter
        vm.prank(host);
        vm.expectRevert(NodeRegistryAndVault.RouterNotSet.selector);
        vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );

        // 2. Bind router once; second call must revert RouterAlreadySet
        vm.expectEmit(true, false, false, false, address(vault));
        emit NodeRegistryAndVault.RouterSet(router);
        vault.setRouter(router);
        assertEq(vault.router(), router);

        vm.expectRevert(NodeRegistryAndVault.RouterAlreadySet.selector);
        vault.setRouter(makeAddr("attackerRouter"));

        // 3. registerNode validation reverts
        vm.startPrank(host);
        vm.expectRevert(NodeRegistryAndVault.InsufficientBond.selector);
        vault.registerNode{value: MIN_BOND - 1}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );

        vm.expectRevert(NodeRegistryAndVault.EmptyMetadata.selector);
        vault.registerNode{value: MIN_BOND}(
            "", "Compute402 Node #1", "C402-N1", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );

        vm.expectRevert(NodeRegistryAndVault.InvalidShareConfig.selector);
        vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", 0, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );

        vm.expectRevert(NodeRegistryAndVault.InvalidShareConfig.selector);
        vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", 10.5e18, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );

        vm.expectRevert(NodeRegistryAndVault.ZeroAmount.selector);
        vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", MAX_SHARES, 0, TARGET_REVENUE_USDC
        );

        vm.expectRevert(NodeRegistryAndVault.ZeroAmount.selector);
        vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Compute402 Node #1", "C402-N1", MAX_SHARES, SHARE_PRICE_USDC, 0
        );
        vm.stopPrank();

        // 4. Happy-path registration
        uint256 nodeId = _registerDefaultNode();
        assertEq(nodeId, 1);
        assertEq(vault.nextNodeId(), 2);
        assertEq(address(vault).balance, MIN_BOND);

        NodeRegistryAndVault.NodeInfo memory info = vault.getNode(1);
        assertEq(info.host, host);
        assertTrue(info.revenueToken != address(0));
        assertEq(info.metadataURI, METADATA_URI);
        assertEq(info.avaxBond, MIN_BOND);
        assertEq(info.maxShares, MAX_SHARES);
        assertEq(info.sharePriceUsdc, SHARE_PRICE_USDC);
        assertEq(info.targetRevenueForFullVest, TARGET_REVENUE_USDC);
        assertTrue(info.isActive);
        assertFalse(info.isSlashed);

        (address execHost, address execToken, bool execActive) = vault.getNodeExecutionInfo(1);
        assertEq(execHost, host);
        assertEq(execToken, info.revenueToken);
        assertTrue(execActive);

        NodeRevenueToken token = NodeRevenueToken(payable(info.revenueToken));
        assertEq(token.name(), "Compute402 Node #1");
        assertEq(token.symbol(), "C402-N1");
        assertEq(token.nodeId(), 1);
        assertEq(token.registry(), address(vault));
        assertEq(token.router(), router);
        assertEq(address(token.usdc()), address(usdc));
    }

    /*//////////////////////////////////////////////////////////////
                2. PRIMARY SHARE PURCHASE & 2% IPO FEE
    //////////////////////////////////////////////////////////////*/

    function test_PrimarySharePurchaseAndIpoFeeSplit() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();
        NodeRegistryAndVault.NodeInfo memory infoBefore = vault.getNode(nodeId);

        // Alice buys 10e18 shares @ $10 = $100 gross -> $2 treasury, $98 vault
        usdc.mint(alice, 100e6);
        vm.startPrank(alice);
        usdc.approve(address(vault), 100e6);

        vm.expectEmit(true, true, false, true, address(vault));
        emit NodeRegistryAndVault.SharesPurchased(nodeId, alice, 10e18, 100e6, 2e6);
        vault.buyShares(nodeId, 10e18);
        vm.stopPrank();

        assertEq(usdc.balanceOf(alice), 0);
        assertEq(usdc.balanceOf(treasury), 2e6);
        assertEq(usdc.balanceOf(address(vault)), 98e6);
        assertEq(IERC20(infoBefore.revenueToken).balanceOf(alice), 10e18);

        NodeRegistryAndVault.NodeInfo memory infoAfter = vault.getNode(nodeId);
        assertEq(infoAfter.sharesSold, 10e18);
        assertEq(infoAfter.totalRaisedNetUsdc, 98e6);
    }

    /*//////////////////////////////////////////////////////////////
              3. ANTI-DUST FREE-SHARE EXPLOIT DEFENSE
    //////////////////////////////////////////////////////////////*/

    function test_AntiDustFreeShareExploitAndCapDefense() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        usdc.mint(alice, 2_000e6);
        vm.startPrank(alice);
        usdc.approve(address(vault), type(uint256).max);

        // Non-existent node
        vm.expectRevert(NodeRegistryAndVault.NodeNotFound.selector);
        vault.buyShares(999, 1e18);

        // 0 shares, 1 wei, 0.5e18, and 1.5e18 must all revert InvalidShareAmount
        vm.expectRevert(NodeRegistryAndVault.InvalidShareAmount.selector);
        vault.buyShares(nodeId, 0);

        vm.expectRevert(NodeRegistryAndVault.InvalidShareAmount.selector);
        vault.buyShares(nodeId, 1);

        vm.expectRevert(NodeRegistryAndVault.InvalidShareAmount.selector);
        vault.buyShares(nodeId, 0.5e18);

        vm.expectRevert(NodeRegistryAndVault.InvalidShareAmount.selector);
        vault.buyShares(nodeId, 1.5e18);

        // Exceeding maxShares (100e18) reverts ExceedsMaxShares
        vm.expectRevert(NodeRegistryAndVault.ExceedsMaxShares.selector);
        vault.buyShares(nodeId, 101e18);

        // Buying exact maxShares succeeds, then 1 more whole share reverts ExceedsMaxShares
        vault.buyShares(nodeId, 100e18);
        vm.expectRevert(NodeRegistryAndVault.ExceedsMaxShares.selector);
        vault.buyShares(nodeId, 1e18);
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
             4. MILESTONE VESTING CURVE (ANTI-RUG-PULL)
    //////////////////////////////////////////////////////////////*/

    function test_MilestoneVestingCurveAndAntiRugPull() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();
        _fundAndBuyShares(alice, nodeId, 10e18); // $98e6 net locked in vault, target = $400e6

        // At $0 protocol revenue, nothing is vested and host cannot rug-pull
        assertEq(vault.vestedAmount(nodeId), 0);

        vm.prank(stranger);
        vm.expectRevert(NodeRegistryAndVault.Unauthorized.selector);
        vault.claimVestedProceeds(nodeId);

        vm.prank(host);
        vm.expectRevert(NodeRegistryAndVault.NothingToClaim.selector);
        vault.claimVestedProceeds(nodeId);

        // Router records 25% of target revenue ($100e6 / $400e6) -> 25% of $98e6 = $24.50 (24_500_000)
        vm.prank(router);
        vault.recordSuccess(nodeId, 100e6);

        assertEq(vault.vestedAmount(nodeId), 24_500_000);

        vm.prank(host);
        vm.expectEmit(true, true, false, true, address(vault));
        emit NodeRegistryAndVault.VestedProceedsClaimed(nodeId, host, 24_500_000);
        vault.claimVestedProceeds(nodeId);

        assertEq(usdc.balanceOf(host), 24_500_000);
        assertEq(usdc.balanceOf(address(vault)), 73_500_000);

        // Immediate duplicate claim reverts NothingToClaim
        vm.prank(host);
        vm.expectRevert(NodeRegistryAndVault.NothingToClaim.selector);
        vault.claimVestedProceeds(nodeId);

        // Router records another $500e6 -> cumulative $600e6 = 150% of $400e6 target
        // Vesting must cap strictly at 100% ($98e6) and never overdraw vault
        vm.prank(router);
        vault.recordSuccess(nodeId, 500e6);

        assertEq(vault.vestedAmount(nodeId), 98_000_000);

        vm.prank(host);
        vault.claimVestedProceeds(nodeId);

        assertEq(usdc.balanceOf(host), 98_000_000);
        assertEq(usdc.balanceOf(address(vault)), 0);

        vm.prank(host);
        vm.expectRevert(NodeRegistryAndVault.NothingToClaim.selector);
        vault.claimVestedProceeds(nodeId);
    }

    /*//////////////////////////////////////////////////////////////
                    5. CONSECUTIVE FAILURE RESET
    //////////////////////////////////////////////////////////////*/

    function test_ConsecutiveFailureResetOnSuccess() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        // Unauthorized callers cannot record success or failure
        vm.startPrank(stranger);
        vm.expectRevert(NodeRegistryAndVault.Unauthorized.selector);
        vault.recordFailure(nodeId);
        vm.expectRevert(NodeRegistryAndVault.Unauthorized.selector);
        vault.recordSuccess(nodeId, 1e6);
        vm.stopPrank();

        // 2 failures -> threshold (3) not met
        vm.startPrank(router);
        vault.recordFailure(nodeId);
        vault.recordFailure(nodeId);
        vm.stopPrank();

        assertEq(vault.getNode(nodeId).consecutiveFailures, 2);

        vm.prank(stranger);
        vm.expectRevert(NodeRegistryAndVault.SlashThresholdNotMet.selector);
        vault.slashNode(nodeId);

        // 1 success resets consecutiveFailures back to 0
        vm.prank(router);
        vault.recordSuccess(nodeId, 5e6);

        NodeRegistryAndVault.NodeInfo memory info = vault.getNode(nodeId);
        assertEq(info.consecutiveFailures, 0);
        assertEq(info.completedInferences, 1);

        // Another single failure reaches 1 (not 3), so slashNode still reverts
        vm.prank(router);
        vault.recordFailure(nodeId);
        assertEq(vault.getNode(nodeId).consecutiveFailures, 1);

        vm.prank(stranger);
        vm.expectRevert(NodeRegistryAndVault.SlashThresholdNotMet.selector);
        vault.slashNode(nodeId);
    }

    /*//////////////////////////////////////////////////////////////
            6. PERMISSIONLESS SLASHING (WITH SHAREHOLDERS)
    //////////////////////////////////////////////////////////////*/

    function test_PermissionlessSlashingWithShareholders() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();
        _fundAndBuyShares(alice, nodeId, 10e18);

        _triggerThreeFailures(nodeId);

        NodeRegistryAndVault.NodeInfo memory preSlash = vault.getNode(nodeId);
        uint256 treasuryAvaxBefore = treasury.balance;

        // Random stranger triggers slash on 0.2 AVAX bond -> 0.1 AVAX slashed:
        // 0.09 AVAX (90%) -> NodeRevenueToken, 0.01 AVAX (10%) -> treasury
        vm.prank(stranger);
        vm.expectEmit(true, true, false, true, address(vault));
        emit NodeRegistryAndVault.NodeSlashed(nodeId, stranger, 0.1 ether, 0.09 ether, 0.01 ether);
        vault.slashNode(nodeId);

        NodeRegistryAndVault.NodeInfo memory postSlash = vault.getNode(nodeId);
        assertEq(postSlash.avaxBond, 0.1 ether);
        assertFalse(postSlash.isActive);
        assertTrue(postSlash.isSlashed);
        assertEq(postSlash.remainingUnvestedUsdc, 98e6);
        assertEq(address(vault).balance, 0.1 ether);
        assertEq(preSlash.revenueToken.balance, 0.09 ether);
        assertEq(treasury.balance - treasuryAvaxBefore, 0.01 ether);

        // Verify Alice's pending AVAX dividend inside NodeRevenueToken equals 0.09 ether
        (, uint256 pendingAvax) = NodeRevenueToken(payable(preSlash.revenueToken)).pendingDividends(alice);
        assertEq(pendingAvax, 0.09 ether);

        // Buying shares while slashed reverts NodeNotActive
        usdc.mint(bob, 10e6);
        vm.startPrank(bob);
        usdc.approve(address(vault), 10e6);
        vm.expectRevert(NodeRegistryAndVault.NodeNotActive.selector);
        vault.buyShares(nodeId, 1e18);
        vm.stopPrank();

        // Double-slashing reverts NodeAlreadySlashed
        vm.prank(stranger);
        vm.expectRevert(NodeRegistryAndVault.NodeAlreadySlashed.selector);
        vault.slashNode(nodeId);
    }

    /*//////////////////////////////////////////////////////////////
                7. ZERO-SHAREHOLDER SLASH SAFETY
    //////////////////////////////////////////////////////////////*/

    function test_ZeroShareholderSlashRoutesAllSlashedAvaxToTreasury() public {
        _bindRouter();
        _registerDefaultNode(); // Node 1

        // Register Node 2 with 0 shares sold
        vm.prank(host);
        uint256 node2 = vault.registerNode{value: MIN_BOND}(
            "ipfs://QmNode2Empty", "Compute402 Node #2", "C402-N2", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );
        assertEq(node2, 2);

        _triggerThreeFailures(node2);

        uint256 treasuryAvaxBefore = treasury.balance;
        address token2 = vault.getNode(node2).revenueToken;

        // Slashing Node 2 with totalSupply() == 0 must NOT revert NoSharesMinted; 100% of 0.1 AVAX -> treasury
        vm.prank(stranger);
        vm.expectEmit(true, true, false, true, address(vault));
        emit NodeRegistryAndVault.NodeSlashed(node2, stranger, 0.1 ether, 0, 0.1 ether);
        vault.slashNode(node2);

        assertEq(treasury.balance - treasuryAvaxBefore, 0.1 ether);
        assertEq(token2.balance, 0);
        assertEq(vault.getNode(node2).avaxBond, 0.1 ether);
        assertTrue(vault.getNode(node2).isSlashed);
    }

    /*//////////////////////////////////////////////////////////////
      8. SEQUENTIAL MULTI-INVESTOR CLAWBACK + FRACTIONAL SECONDARY EXIT
    //////////////////////////////////////////////////////////////*/

    function test_SequentialMultiInvestorClawbackAndFractionalSecondaryExit() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        // Alice buys 6e18 ($60 gross -> $58.80 net), Bob buys 4e18 ($40 gross -> $39.20 net) => $98 net locked
        _fundAndBuyShares(alice, nodeId, 6e18);
        _fundAndBuyShares(bob, nodeId, 4e18);
        assertEq(vault.getNode(nodeId).totalRaisedNetUsdc, 98e6);

        // Host earns 50% of target revenue ($200e6 / $400e6) -> $49 vested, $49 unvested
        vm.prank(router);
        vault.recordSuccess(nodeId, 200e6);
        assertEq(vault.vestedAmount(nodeId), 49e6);

        // Alice transfers 0.5e18 shares to Charlie on the secondary market (fractional balance!)
        address tokenAddr = vault.getNode(nodeId).revenueToken;
        vm.prank(alice);
        IERC20(tokenAddr).transfer(charlie, 0.5e18);

        // Clawback before slash must revert NodeNotSlashed
        vm.prank(alice);
        vm.expectRevert(NodeRegistryAndVault.NodeNotSlashed.selector);
        vault.clawbackUnvested(nodeId, 5.5e18);

        // Node suffers 3 consecutive failures and gets slashed (0.09 AVAX to token pool)
        _triggerThreeFailures(nodeId);
        vm.prank(stranger);
        vault.slashNode(nodeId);

        assertEq(vault.getNode(nodeId).remainingUnvestedUsdc, 49e6);

        uint256 aliceAvaxBefore = alice.balance;
        uint256 bobAvaxBefore = bob.balance;
        uint256 charlieAvaxBefore = charlie.balance;

        // 1. Alice claws back 5.5e18 out of 10e18 (55% of $49 = $26.95 USDC; 55% of 0.09 AVAX = 0.0495 AVAX)
        vm.prank(alice);
        vault.clawbackUnvested(nodeId, 5.5e18);
        assertEq(usdc.balanceOf(alice), 26_950_000);
        assertEq(alice.balance - aliceAvaxBefore, 0.0495 ether);

        // 2. Bob claws back 4e18 out of remaining 4.5e18 (4/4.5 of $22.05 = $19.60 USDC; 40% of 0.09 AVAX = 0.036 AVAX)
        vm.prank(bob);
        vault.clawbackUnvested(nodeId, 4e18);
        assertEq(usdc.balanceOf(bob), 19_600_000);
        assertEq(bob.balance - bobAvaxBefore, 0.036 ether);

        // 3. Charlie claws back fractional 0.5e18 out of remaining 0.5e18 ($2.45 USDC; 5% of 0.09 AVAX = 0.0045 AVAX)
        vm.prank(charlie);
        vault.clawbackUnvested(nodeId, 0.5e18);
        assertEq(usdc.balanceOf(charlie), 2_450_000);
        assertEq(charlie.balance - charlieAvaxBefore, 0.0045 ether);

        // Post-clawback invariants
        NodeRegistryAndVault.NodeInfo memory postClawback = vault.getNode(nodeId);
        assertEq(postClawback.remainingUnvestedUsdc, 0);
        assertTrue(postClawback.hasClawbackOccurred);
        assertEq(IERC20(tokenAddr).totalSupply(), 0);
        assertEq(tokenAddr.balance, 0);

        // Host can still claim their legitimately earned $49 vested USDC
        vm.prank(host);
        vault.claimVestedProceeds(nodeId);
        assertEq(usdc.balanceOf(host), 49_000_000);
        assertEq(usdc.balanceOf(address(vault)), 0);
    }

    /*//////////////////////////////////////////////////////////////
          9. REACTIVATION GUARD — PARTIAL CLAWBACK BLOCKED
    //////////////////////////////////////////////////////////////*/

    function test_ReactivationBlockedDuringPartialClawback() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        _fundAndBuyShares(alice, nodeId, 6e18);
        _fundAndBuyShares(bob, nodeId, 4e18);

        _triggerThreeFailures(nodeId);
        vault.slashNode(nodeId);

        // Alice claws back, leaving Bob still holding 4e18 shares
        vm.prank(alice);
        vault.clawbackUnvested(nodeId, 6e18);

        // Host attempting reactivation while Bob still holds shares must revert PartialClawbackInProgress
        vm.prank(host);
        vm.expectRevert(NodeRegistryAndVault.PartialClawbackInProgress.selector);
        vault.topUpBondAndReactivate{value: 0.1 ether}(nodeId);
    }

    /*//////////////////////////////////////////////////////////////
         10. CLEAN FULL-RESET REACTIVATION (DEMO REPLAY PROOF)
    //////////////////////////////////////////////////////////////*/

    function test_CleanFullResetReactivationSettlesHostAndAllowsFreshIpo() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        // Round 1: Alice (6e18) & Bob (4e18) invest -> $98 net locked
        _fundAndBuyShares(alice, nodeId, 6e18);
        _fundAndBuyShares(bob, nodeId, 4e18);

        // Host vests 50% ($49e6) via protocol work, claims $19e6 early, leaving $30e6 unclaimed vested
        vm.prank(router);
        vault.recordSuccess(nodeId, 200e6); // $49e6 vested

        // Slash node ($49e6 remainingUnvestedUsdc, $49e6 unclaimed vested in vault)
        _triggerThreeFailures(nodeId);
        vault.slashNode(nodeId);

        // Both Alice and Bob claw back 100% of shares -> totalSupply() == 0
        vm.prank(alice);
        vault.clawbackUnvested(nodeId, 6e18);
        vm.prank(bob);
        vault.clawbackUnvested(nodeId, 4e18);

        assertEq(usdc.balanceOf(address(vault)), 49e6); // Unclaimed pre-slash vested USDC belonging to host

        // Host tops up 0.1 ether and reactivates nodeId = 1
        vm.prank(host);
        vm.expectEmit(true, true, false, true, address(vault));
        emit NodeRegistryAndVault.NodeReactivated(nodeId, host, 0.2 ether, true);
        vault.topUpBondAndReactivate{value: 0.1 ether}(nodeId);

        // Pre-slash vested $49e6 auto-paid to host; vault USDC balance is cleanly 0
        assertEq(usdc.balanceOf(host), 49e6);
        assertEq(usdc.balanceOf(address(vault)), 0);

        NodeRegistryAndVault.NodeInfo memory resetInfo = vault.getNode(nodeId);
        assertTrue(resetInfo.isActive);
        assertFalse(resetInfo.isSlashed);
        assertFalse(resetInfo.hasClawbackOccurred);
        assertEq(resetInfo.avaxBond, 0.2 ether);
        assertEq(resetInfo.sharesSold, 0);
        assertEq(resetInfo.totalRaisedNetUsdc, 0);
        assertEq(resetInfo.hostWithdrawnUsdc, 0);
        assertEq(resetInfo.totalProtocolRevenue, 0);
        assertEq(resetInfo.remainingUnvestedUsdc, 0);
        assertEq(resetInfo.consecutiveFailures, 0);

        // Round 2 (Demo Replay): Charlie cleanly buys 5e18 shares on the exact same nodeId = 1
        _fundAndBuyShares(charlie, nodeId, 5e18);
        NodeRegistryAndVault.NodeInfo memory round2Info = vault.getNode(nodeId);
        assertEq(round2Info.sharesSold, 5e18);
        assertEq(round2Info.totalRaisedNetUsdc, 49e6);
        assertEq(IERC20(round2Info.revenueToken).balanceOf(charlie), 5e18);

        // Charlie must have zero phantom dividends from Round 1's slash
        (uint256 pendingUsdc, uint256 pendingAvax) =
            NodeRevenueToken(payable(round2Info.revenueToken)).pendingDividends(charlie);
        assertEq(pendingUsdc, 0);
        assertEq(pendingAvax, 0);
    }

    /*//////////////////////////////////////////////////////////////
                    11. NO-CLAWBACK REACTIVATION
    //////////////////////////////////////////////////////////////*/

    function test_NoClawbackReactivationPreservesExistingShareholders() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        _fundAndBuyShares(alice, nodeId, 6e18);
        _fundAndBuyShares(bob, nodeId, 4e18);

        vm.prank(router);
        vault.recordSuccess(nodeId, 100e6); // 25% vested ($24.5e6)

        _triggerThreeFailures(nodeId);
        vault.slashNode(nodeId);

        // Non-host cannot reactivate
        vm.prank(stranger);
        vm.expectRevert(NodeRegistryAndVault.Unauthorized.selector);
        vault.topUpBondAndReactivate{value: 0.1 ether}(nodeId);

        // Topping up less than needed to reach minBond (0.1 + 0.05 < 0.2) reverts InsufficientBond
        vm.prank(host);
        vm.expectRevert(NodeRegistryAndVault.InsufficientBond.selector);
        vault.topUpBondAndReactivate{value: 0.05 ether}(nodeId);

        // Note: InsufficientBond reverted entire tx, so bond is still 0.1 ether; now top up 0.1 ether
        vm.prank(host);
        vm.expectEmit(true, true, false, true, address(vault));
        emit NodeRegistryAndVault.NodeReactivated(nodeId, host, 0.2 ether, false);
        vault.topUpBondAndReactivate{value: 0.1 ether}(nodeId);

        NodeRegistryAndVault.NodeInfo memory info = vault.getNode(nodeId);
        assertTrue(info.isActive);
        assertFalse(info.isSlashed);
        assertFalse(info.hasClawbackOccurred);
        assertEq(info.avaxBond, 0.2 ether);
        assertEq(info.sharesSold, 10e18);
        assertEq(info.totalRaisedNetUsdc, 98e6);
        assertEq(info.totalProtocolRevenue, 100e6);
        assertEq(info.remainingUnvestedUsdc, 0);
        assertEq(IERC20(info.revenueToken).balanceOf(alice), 6e18);
        assertEq(IERC20(info.revenueToken).balanceOf(bob), 4e18);
    }

    /*//////////////////////////////////////////////////////////////
                  SECURITY & REENTRANCY EDGE CASES
    //////////////////////////////////////////////////////////////*/

    function test_DirectAvaxTransferReverts() public {
        (bool ok, bytes memory ret) = address(vault).call{value: 1 ether}("");
        assertFalse(ok);
        assertEq(bytes4(ret), NodeRegistryAndVault.DirectAvaxNotAllowed.selector);
    }

    function test_ReentrancyBlockedDuringClawbackAvaxCallback() public {
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        ReentrantClawbackAttacker attacker = new ReentrantClawbackAttacker(vault, nodeId);
        usdc.mint(address(attacker), 20e6);
        attacker.buy(usdc, 2e18, 20e6);

        _triggerThreeFailures(nodeId);
        vault.slashNode(nodeId);

        // Attacker burns 1e18 share; during AVAX receive() it tries to re-enter clawbackUnvested(nodeId, 1e18)
        attacker.attackClawback(1e18);

        assertTrue(attacker.attemptedReentry());
        assertEq(attacker.capturedErrorSelector(), ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
    }

    function test_SlashRevertsIfTreasuryRejectsAvax() public {
        RejectingTreasury badTreasury = new RejectingTreasury();
        vault.setTreasury(address(badTreasury));
        _bindRouter();
        uint256 nodeId = _registerDefaultNode();

        _triggerThreeFailures(nodeId);

        vm.expectRevert(NodeRegistryAndVault.AvaxTransferFailed.selector);
        vault.slashNode(nodeId);
    }

    /*//////////////////////////////////////////////////////////////
      12. FUZZ TEST: VAULT SOLVENCY ACROSS VESTING AND CLAWBACKS
    //////////////////////////////////////////////////////////////*/

    function testFuzz_VaultSolvencyAcrossVestingAndClawbacks(
        uint256 wholeShares1,
        uint256 wholeShares2,
        uint256 sharePriceUsdc,
        uint256 targetRevenue,
        uint256 protocolRevenue,
        bool claimPreSlash
    ) public {
        wholeShares1 = bound(wholeShares1, 1, 500);
        wholeShares2 = bound(wholeShares2, 1, 500);
        sharePriceUsdc = bound(sharePriceUsdc, 1e4, 10_000e6); // $0.01 .. $10,000 per share
        targetRevenue = bound(targetRevenue, 1e6, 10_000_000e6);
        protocolRevenue = bound(protocolRevenue, 0, targetRevenue * 2);

        _bindRouter();

        uint256 shares1 = wholeShares1 * 1e18;
        uint256 shares2 = wholeShares2 * 1e18;

        vm.prank(host);
        uint256 nodeId = vault.registerNode{value: MIN_BOND}(
            METADATA_URI, "Fuzz Node", "FN1", shares1 + shares2, sharePriceUsdc, targetRevenue
        );

        uint256 totalGrossPaidIn;
        uint256 treasuryIpoFee;
        {
            uint256 treasuryBefore = usdc.balanceOf(treasury);
            uint256 gross1 = _fundAndBuyShares(alice, nodeId, shares1);
            uint256 gross2 = _fundAndBuyShares(bob, nodeId, shares2);
            totalGrossPaidIn = gross1 + gross2;
            treasuryIpoFee = usdc.balanceOf(treasury) - treasuryBefore;
        }

        if (protocolRevenue > 0) {
            vm.prank(router);
            vault.recordSuccess(nodeId, protocolRevenue);
        }

        uint256 hostClaimed = 0;
        if (claimPreSlash && vault.vestedAmount(nodeId) > 0) {
            uint256 hostBefore = usdc.balanceOf(host);
            vm.prank(host);
            vault.claimVestedProceeds(nodeId);
            hostClaimed += usdc.balanceOf(host) - hostBefore;
        }

        _triggerThreeFailures(nodeId);
        vault.slashNode(nodeId);

        uint256 investor1Clawback;
        uint256 investor2Clawback;
        {
            uint256 aliceBefore = usdc.balanceOf(alice);
            vm.prank(alice);
            vault.clawbackUnvested(nodeId, shares1);
            investor1Clawback = usdc.balanceOf(alice) - aliceBefore;

            uint256 bobBefore = usdc.balanceOf(bob);
            vm.prank(bob);
            vault.clawbackUnvested(nodeId, shares2);
            investor2Clawback = usdc.balanceOf(bob) - bobBefore;
        }

        if (vault.vestedAmount(nodeId) > vault.nodes(nodeId).hostWithdrawnUsdc) {
            uint256 hostBefore = usdc.balanceOf(host);
            vm.prank(host);
            vault.claimVestedProceeds(nodeId);
            hostClaimed += usdc.balanceOf(host) - hostBefore;
        }

        uint256 totalPaidOut = treasuryIpoFee + hostClaimed + investor1Clawback + investor2Clawback;
        uint256 vaultDust = usdc.balanceOf(address(vault));

        assertLe(totalPaidOut, totalGrossPaidIn);
        assertEq(totalPaidOut + vaultDust, totalGrossPaidIn);
        assertLe(vaultDust, 1);
    }
}
