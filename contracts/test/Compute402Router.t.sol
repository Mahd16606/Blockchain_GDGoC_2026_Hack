// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {NodeRevenueToken} from "../src/NodeRevenueToken.sol";
import {Compute402Router} from "../src/Compute402Router.sol";

/// @title Compute402RouterTest
/// @notice End-to-end integration, security, and zero-dust conservation fuzz test suite for `Compute402Router`.
contract Compute402RouterTest is Test {
    MockUSDC internal usdc;
    NodeRegistryAndVault internal registry;
    Compute402Router internal router;

    address internal treasury;
    address internal host;
    address internal investor;
    address internal relayer;
    address internal stranger;

    uint256 internal payerPk;
    address internal payer;

    uint256 internal hostPk;
    address internal hostSigner;

    uint256 internal constant MIN_BOND = 0.2 ether;
    uint64 internal constant INITIAL_TTL = 8;
    uint256 internal constant MAX_SHARES = 100e18;
    uint256 internal constant SHARE_PRICE_USDC = 10e6;
    uint256 internal constant TARGET_REVENUE_USDC = 400e6;

    uint256 internal node1;
    uint256 internal node2;
    NodeRevenueToken internal node1Token;
    NodeRevenueToken internal node2Token;

    function setUp() public {
        vm.warp(1_700_000_000);

        treasury = makeAddr("treasury");
        investor = makeAddr("investor");
        relayer = makeAddr("relayer");
        stranger = makeAddr("stranger");

        payerPk = 0xA11CE;
        payer = vm.addr(payerPk);

        hostPk = 0xB0B0;
        hostSigner = vm.addr(hostPk);
        host = hostSigner;

        vm.deal(host, 10 ether);
        vm.deal(relayer, 10 ether);
        vm.deal(stranger, 10 ether);
        // Intentionally leave `payer` with 0 native AVAX to prove gasless EIP-3009 flow works.

        usdc = new MockUSDC();
        registry = new NodeRegistryAndVault(address(usdc), treasury, MIN_BOND);
        router = new Compute402Router(address(usdc), address(registry), treasury, INITIAL_TTL);
        registry.setRouter(address(router));

        // Register Node 1 (will have shareholders) and Node 2 (zero shareholders)
        vm.startPrank(host);
        node1 = registry.registerNode{value: MIN_BOND}(
            "ipfs://QmNode1", "Compute402 Node #1", "C402-N1", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );
        node2 = registry.registerNode{value: MIN_BOND}(
            "ipfs://QmNode2", "Compute402 Node #2", "C402-N2", MAX_SHARES, SHARE_PRICE_USDC, TARGET_REVENUE_USDC
        );
        vm.stopPrank();

        node1Token = NodeRevenueToken(payable(registry.getNode(node1).revenueToken));
        node2Token = NodeRevenueToken(payable(registry.getNode(node2).revenueToken));

        // Investor buys 10e18 shares on Node 1 so Node 1 has active shareholders
        usdc.mint(investor, 100e6);
        vm.startPrank(investor);
        usdc.approve(address(registry), 100e6);
        registry.buyShares(node1, 10e18);
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
                            SIGNING HELPERS
    //////////////////////////////////////////////////////////////*/

    function _signDeliveryAck(uint256 signerPk, bytes32 requestId, bytes32 responseHash, uint256 nodeId)
        internal
        view
        returns (bytes memory sig)
    {
        bytes32 digest = router.hashDeliveryAck(requestId, responseHash, nodeId);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        sig = abi.encodePacked(r, s, v);
    }

    function _signEIP3009(
        uint256 signerPk,
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce
    ) internal view returns (uint8 v, bytes32 r, bytes32 s) {
        bytes32 structHash = keccak256(
            abi.encode(usdc.RECEIVE_WITH_AUTHORIZATION_TYPEHASH(), from, to, value, validAfter, validBefore, nonce)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", usdc.DOMAIN_SEPARATOR(), structHash));
        (v, r, s) = vm.sign(signerPk, digest);
    }

    function _lockStandard(bytes32 requestId, uint256 nodeId, uint256 amountUsdc) internal {
        usdc.mint(payer, amountUsdc);
        vm.startPrank(payer);
        usdc.approve(address(router), amountUsdc);
        router.lockEscrow(requestId, nodeId, amountUsdc);
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
              CONSTRUCTOR, EIP-712 PARITY & ADMIN GUARDS
    //////////////////////////////////////////////////////////////*/

    function test_ConstructorValidationAndDomainSeparator() public {
        vm.expectRevert(Compute402Router.ZeroAddress.selector);
        new Compute402Router(address(0), address(registry), treasury, INITIAL_TTL);

        vm.expectRevert(Compute402Router.ZeroAddress.selector);
        new Compute402Router(address(usdc), address(0), treasury, INITIAL_TTL);

        vm.expectRevert(Compute402Router.ZeroAddress.selector);
        new Compute402Router(address(usdc), address(registry), address(0), INITIAL_TTL);

        vm.expectRevert(Compute402Router.InvalidTTL.selector);
        new Compute402Router(address(usdc), address(registry), treasury, 4);

        vm.expectRevert(Compute402Router.InvalidTTL.selector);
        new Compute402Router(address(usdc), address(registry), treasury, 301);

        bytes32 expectedDomainSeparator = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes("Compute402Router")),
                keccak256(bytes("1")),
                block.chainid,
                address(router)
            )
        );
        assertEq(router.DOMAIN_SEPARATOR(), expectedDomainSeparator);
    }

    /*//////////////////////////////////////////////////////////////
       1. STANDARD LOCK + DUAL-SIGNED CAPTURE (WITH SHAREHOLDERS)
    //////////////////////////////////////////////////////////////*/

    function test_StandardLockAndDualSignedCaptureWithShareholders() public {
        bytes32 requestId = keccak256("req-standard-1");
        bytes32 responseHash = keccak256("Hello from Avalanche GPU Node #1");
        uint256 amount = 2_000; // $0.002 USDC

        uint256 hostBefore = usdc.balanceOf(host);
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 tokenBefore = usdc.balanceOf(address(node1Token));

        usdc.mint(payer, amount);
        vm.startPrank(payer);
        usdc.approve(address(router), amount);

        vm.expectEmit(true, true, true, true, address(router));
        emit Compute402Router.EscrowLocked(
            requestId, node1, payer, amount, uint64(block.timestamp + INITIAL_TTL), false
        );
        router.lockEscrow(requestId, node1, amount);
        vm.stopPrank();

        assertEq(usdc.balanceOf(address(router)), amount);

        bytes memory ackSig = _signDeliveryAck(payerPk, requestId, responseHash, node1);

        vm.prank(relayer);
        vm.expectEmit(true, true, false, true, address(router));
        emit Compute402Router.PaymentCaptured(requestId, node1, responseHash, 1_400, 500, 100);
        router.capturePayment(requestId, responseHash, ackSig);

        assertEq(usdc.balanceOf(host) - hostBefore, 1_400);
        assertEq(usdc.balanceOf(address(node1Token)) - tokenBefore, 500);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 100);
        assertEq(usdc.balanceOf(address(router)), 0);

        // Verify investor can claim the 500 USDC dividend from NodeRevenueToken
        (uint256 pendingUsdc, uint256 pendingAvax) = node1Token.pendingDividends(investor);
        assertEq(pendingUsdc, 500);
        assertEq(pendingAvax, 0);

        uint256 investorBefore = usdc.balanceOf(investor);
        vm.prank(investor);
        node1Token.claimDividends();
        assertEq(usdc.balanceOf(investor) - investorBefore, 500);

        // Verify registry counters updated
        NodeRegistryAndVault.NodeInfo memory info = registry.getNode(node1);
        assertEq(info.completedInferences, 1);
        assertEq(info.totalProtocolRevenue, amount);

        // Verify escrow status is Captured
        (,,,, Compute402Router.EscrowStatus status) = router.escrows(requestId);
        assertEq(uint8(status), uint8(Compute402Router.EscrowStatus.Captured));
    }

    /*//////////////////////////////////////////////////////////////
        2. GASLESS EIP-3009 LOCK WITH AUTHORIZATION + CAPTURE
    //////////////////////////////////////////////////////////////*/

    function test_GaslessEIP3009LockAndCapture() public {
        bytes32 requestId = keccak256("req-eip3009-1");
        bytes32 responseHash = keccak256("Gasless x402 response");
        bytes32 nonce = keccak256("eip3009-nonce-1");
        uint256 amount = 2_000;
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;

        // Payer has 0 native AVAX and 0 ERC-20 allowance
        assertEq(payer.balance, 0);
        assertEq(usdc.allowance(payer, address(router)), 0);
        usdc.mint(payer, amount);

        (uint8 v, bytes32 r, bytes32 s) =
            _signEIP3009(payerPk, payer, address(router), amount, validAfter, validBefore, nonce);

        // Relayer submits gasless lock on payer's behalf
        vm.prank(relayer);
        vm.expectEmit(true, true, true, true, address(router));
        emit Compute402Router.EscrowLocked(requestId, node1, payer, amount, uint64(block.timestamp + INITIAL_TTL), true);
        router.lockEscrowWithAuthorization(requestId, node1, amount, payer, validAfter, validBefore, nonce, v, r, s);

        assertEq(usdc.balanceOf(payer), 0);
        assertEq(usdc.balanceOf(address(router)), amount);
        assertTrue(usdc.authorizationState(payer, nonce));

        // Relayer submits dual-signed capture
        bytes memory ackSig = _signDeliveryAck(payerPk, requestId, responseHash, node1);
        uint256 hostBefore = usdc.balanceOf(host);
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.prank(relayer);
        router.capturePayment(requestId, responseHash, ackSig);

        assertEq(usdc.balanceOf(host) - hostBefore, 1_400);
        assertEq(usdc.balanceOf(address(node1Token)), 500);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 100);
        assertEq(usdc.balanceOf(address(router)), 0);
    }

    /*//////////////////////////////////////////////////////////////
                    3. ZERO-SHAREHOLDER FALLBACK
    //////////////////////////////////////////////////////////////*/

    function test_ZeroShareholderFallbackRoutes95PercentToHost() public {
        assertEq(node2Token.totalSupply(), 0);

        bytes32 requestId = keccak256("req-node2-empty");
        bytes32 responseHash = keccak256("Node 2 output");
        uint256 amount = 10_000; // $0.01 USDC

        _lockStandard(requestId, node2, amount);
        bytes memory ackSig = _signDeliveryAck(payerPk, requestId, responseHash, node2);

        uint256 hostBefore = usdc.balanceOf(host);
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        vm.prank(relayer);
        vm.expectEmit(true, true, false, true, address(router));
        emit Compute402Router.PaymentCaptured(requestId, node2, responseHash, 9_500, 0, 500);
        router.capturePayment(requestId, responseHash, ackSig);

        assertEq(usdc.balanceOf(host) - hostBefore, 9_500);
        assertEq(usdc.balanceOf(address(node2Token)), 0);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 500);
        assertEq(usdc.balanceOf(address(router)), 0);
    }

    /*//////////////////////////////////////////////////////////////
          4. GARBAGE-HASH & SPOOFED-SIGNATURE EXPLOIT DEFENSE
    //////////////////////////////////////////////////////////////*/

    function test_GarbageHashAndSpoofedSignatureReverts() public {
        bytes32 requestId = keccak256("req-spoof-check");
        bytes32 validHash = keccak256("Authentic LLM response");
        bytes32 garbageHash = keccak256("Corrupted garbage payload");
        uint256 amount = 2_000;

        _lockStandard(requestId, node1, amount);

        // 1. Empty responseHash reverts EmptyResponseHash
        bytes memory validSig = _signDeliveryAck(payerPk, requestId, validHash, node1);
        vm.prank(host);
        vm.expectRevert(Compute402Router.EmptyResponseHash.selector);
        router.capturePayment(requestId, bytes32(0), validSig);

        // 2. Host signs DeliveryAck with host's own key instead of payer -> InvalidDeliveryAck
        bytes memory hostForgedSig = _signDeliveryAck(hostPk, requestId, validHash, node1);
        vm.prank(host);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(requestId, validHash, hostForgedSig);

        // 3. Host swaps responseHash to garbageHash while reusing payer's sig for validHash -> InvalidDeliveryAck
        vm.prank(host);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(requestId, garbageHash, validSig);

        // 4. Host replays valid DeliveryAck signed for nodeId = 2 against escrow locked for nodeId = 1 -> InvalidDeliveryAck
        bytes memory wrongNodeSig = _signDeliveryAck(payerPk, requestId, validHash, node2);
        vm.prank(host);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(requestId, validHash, wrongNodeSig);

        // 5. Malformed short signature cleanly reverts InvalidDeliveryAck
        vm.prank(host);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(requestId, validHash, hex"1234");
    }

    /*//////////////////////////////////////////////////////////////
              5. LATE-CAPTURE WINDOW (RPC JITTER GRACE)
    //////////////////////////////////////////////////////////////*/

    function test_LateCaptureSucceedsBeforeRefundExpired() public {
        bytes32 requestId = keccak256("req-late-capture");
        bytes32 responseHash = keccak256("Delivered right before jitter");
        uint256 amount = 2_000;

        _lockStandard(requestId, node1, amount);
        bytes memory ackSig = _signDeliveryAck(payerPk, requestId, responseHash, node1);

        // Warp past expiresAt (INITIAL_TTL = 8s -> t + 9s) without anyone calling refundExpired
        vm.warp(block.timestamp + INITIAL_TTL + 1);

        vm.prank(relayer);
        router.capturePayment(requestId, responseHash, ackSig);

        assertEq(usdc.balanceOf(address(router)), 0);
        (,,,, Compute402Router.EscrowStatus status) = router.escrows(requestId);
        assertEq(uint8(status), uint8(Compute402Router.EscrowStatus.Captured));
    }

    /*//////////////////////////////////////////////////////////////
               6. PERMISSIONLESS TIMEOUT REFUND
    //////////////////////////////////////////////////////////////*/

    function test_PermissionlessTimeoutRefundAndFailureRecording() public {
        bytes32 requestId = keccak256("req-timeout-1");
        bytes32 responseHash = keccak256("Too late");
        uint256 amount = 5_000;

        uint256 lockTime = block.timestamp;
        _lockStandard(requestId, node1, amount);

        // At expiresAt - 1 -> reverts EscrowNotExpired
        vm.warp(lockTime + INITIAL_TTL - 1);
        vm.prank(stranger);
        vm.expectRevert(Compute402Router.EscrowNotExpired.selector);
        router.refundExpired(requestId);

        // At exact expiresAt -> random stranger triggers refundExpired
        vm.warp(lockTime + INITIAL_TTL);
        uint256 payerBefore = usdc.balanceOf(payer);

        vm.prank(stranger);
        vm.expectEmit(true, true, true, true, address(router));
        emit Compute402Router.EscrowRefunded(requestId, node1, payer, amount, stranger);
        router.refundExpired(requestId);

        assertEq(usdc.balanceOf(payer) - payerBefore, amount);
        assertEq(usdc.balanceOf(address(router)), 0);
        assertEq(registry.getNode(node1).consecutiveFailures, 1);

        // Subsequent capturePayment on refunded escrow must revert EscrowNotLocked
        bytes memory ackSig = _signDeliveryAck(payerPk, requestId, responseHash, node1);
        vm.prank(relayer);
        vm.expectRevert(Compute402Router.EscrowNotLocked.selector);
        router.capturePayment(requestId, responseHash, ackSig);
    }

    /*//////////////////////////////////////////////////////////////
                7. REPLAY & DOUBLE-SPEND PROTECTION
    //////////////////////////////////////////////////////////////*/

    function test_ReplayDoubleSpendAndValidationGuards() public {
        // Basic lock validation guards
        vm.startPrank(payer);
        vm.expectRevert(Compute402Router.InvalidRequestId.selector);
        router.lockEscrow(bytes32(0), node1, 1_000);

        vm.expectRevert(Compute402Router.ZeroAmount.selector);
        router.lockEscrow(keccak256("req-zero-amt"), node1, 0);

        vm.expectRevert(Compute402Router.NodeNotFound.selector);
        router.lockEscrow(keccak256("req-missing-node"), 999, 1_000);
        vm.stopPrank();

        // Duplicate requestId reverts RequestAlreadyExists
        bytes32 req1 = keccak256("req-replay-1");
        _lockStandard(req1, node1, 2_000);

        usdc.mint(payer, 2_000);
        vm.startPrank(payer);
        usdc.approve(address(router), 2_000);
        vm.expectRevert(Compute402Router.RequestAlreadyExists.selector);
        router.lockEscrow(req1, node1, 2_000);
        vm.stopPrank();

        // Double capturePayment reverts EscrowNotLocked
        bytes32 respHash = keccak256("resp-1");
        bytes memory sig = _signDeliveryAck(payerPk, req1, respHash, node1);
        router.capturePayment(req1, respHash, sig);

        vm.expectRevert(Compute402Router.EscrowNotLocked.selector);
        router.capturePayment(req1, respHash, sig);

        // refundExpired on an already-captured escrow reverts EscrowNotLocked even after TTL
        vm.warp(block.timestamp + INITIAL_TTL + 10);
        vm.expectRevert(Compute402Router.EscrowNotLocked.selector);
        router.refundExpired(req1);

        // Double refundExpired reverts EscrowNotLocked
        bytes32 req2 = keccak256("req-replay-2");
        _lockStandard(req2, node1, 2_000);
        vm.warp(block.timestamp + INITIAL_TTL);
        router.refundExpired(req2);

        vm.expectRevert(Compute402Router.EscrowNotLocked.selector);
        router.refundExpired(req2);
    }

    /*//////////////////////////////////////////////////////////////
                  8. INACTIVE / SLASHED NODE GUARD
    //////////////////////////////////////////////////////////////*/

    function test_InactiveSlashedNodeBlocksNewEscrows() public {
        // Trigger 3 consecutive timeouts on Node 1 via refundExpired
        for (uint256 i = 0; i < 3; i++) {
            bytes32 reqId = keccak256(abi.encodePacked("timeout-strike-", i));
            _lockStandard(reqId, node1, 1_000);
            vm.warp(block.timestamp + INITIAL_TTL);
            router.refundExpired(reqId);
        }

        // Permissionlessly slash Node 1 -> isActive becomes false
        vm.prank(stranger);
        registry.slashNode(node1);
        assertFalse(registry.getNode(node1).isActive);

        // Standard lockEscrow reverts NodeNotActive
        usdc.mint(payer, 4_000);
        vm.startPrank(payer);
        usdc.approve(address(router), 2_000);
        vm.expectRevert(Compute402Router.NodeNotActive.selector);
        router.lockEscrow(keccak256("after-slash-std"), node1, 2_000);
        vm.stopPrank();

        // Gasless lockEscrowWithAuthorization reverts NodeNotActive
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("after-slash-nonce");
        (uint8 v, bytes32 r, bytes32 s) =
            _signEIP3009(payerPk, payer, address(router), 2_000, validAfter, validBefore, nonce);

        vm.prank(relayer);
        vm.expectRevert(Compute402Router.NodeNotActive.selector);
        router.lockEscrowWithAuthorization(
            keccak256("after-slash-3009"), node1, 2_000, payer, validAfter, validBefore, nonce, v, r, s
        );
    }

    /*//////////////////////////////////////////////////////////////
                        9. ADMIN TTL & TREASURY BOUNDS
    //////////////////////////////////////////////////////////////*/

    function test_AdminTTLBoundsAndAccessControl() public {
        // Non-owner reverts on setEscrowTTL and setTreasury
        vm.startPrank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        router.setEscrowTTL(30);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, stranger));
        router.setTreasury(stranger);
        vm.stopPrank();

        // Out-of-bounds TTL reverts InvalidTTL
        vm.expectRevert(Compute402Router.InvalidTTL.selector);
        router.setEscrowTTL(4);

        vm.expectRevert(Compute402Router.InvalidTTL.selector);
        router.setEscrowTTL(301);

        // Valid TTL update succeeds and emits event
        vm.expectEmit(false, false, false, true, address(router));
        emit Compute402Router.EscrowTTLUpdated(INITIAL_TTL, 30);
        router.setEscrowTTL(30);
        assertEq(router.escrowTTL(), 30);

        // Boundary TTLs (5 and 300) succeed
        router.setEscrowTTL(5);
        assertEq(router.escrowTTL(), 5);
        router.setEscrowTTL(300);
        assertEq(router.escrowTTL(), 300);

        // Treasury zero-address guard and valid update
        vm.expectRevert(Compute402Router.ZeroAddress.selector);
        router.setTreasury(address(0));

        address newTreasury = makeAddr("newTreasury");
        vm.expectEmit(true, true, false, false, address(router));
        emit Compute402Router.TreasuryUpdated(treasury, newTreasury);
        router.setTreasury(newTreasury);
        assertEq(router.treasury(), newTreasury);
    }

    /*//////////////////////////////////////////////////////////////
              10. FUZZ TEST: ZERO-DUST CONSERVATION
    //////////////////////////////////////////////////////////////*/

    function test_OddMicroAmountsZeroDustConservation() public {
        uint256[4] memory oddAmounts = [uint256(1), uint256(3), uint256(7), uint256(1_001)];

        for (uint256 i = 0; i < oddAmounts.length; i++) {
            _assertCaptureConservesExactUsdc(oddAmounts[i], true, keccak256(abi.encodePacked("odd-sh-", i)));
            _assertCaptureConservesExactUsdc(oddAmounts[i], false, keccak256(abi.encodePacked("odd-nosh-", i)));
        }
    }

    function testFuzz_ZeroDustConservation(uint256 amountUsdc, bool hasShareholders) public {
        amountUsdc = bound(amountUsdc, 1, 10_000_000e6);
        bytes32 reqId = keccak256(abi.encodePacked("fuzz-dust-", amountUsdc, hasShareholders));
        _assertCaptureConservesExactUsdc(amountUsdc, hasShareholders, reqId);
    }

    function _assertCaptureConservesExactUsdc(uint256 amountUsdc, bool hasShareholders, bytes32 reqId) internal {
        uint256 targetNode = hasShareholders ? node1 : node2;
        address targetToken = hasShareholders ? address(node1Token) : address(node2Token);

        uint256 hostBefore = usdc.balanceOf(host);
        uint256 tokenBefore = usdc.balanceOf(targetToken);
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        _lockStandard(reqId, targetNode, amountUsdc);

        bytes32 respHash = keccak256(abi.encodePacked("resp-", reqId));
        bytes memory sig = _signDeliveryAck(payerPk, reqId, respHash, targetNode);

        vm.prank(relayer);
        router.capturePayment(reqId, respHash, sig);

        uint256 hostUsdc = usdc.balanceOf(host) - hostBefore;
        uint256 shareholderUsdc = usdc.balanceOf(targetToken) - tokenBefore;
        uint256 treasuryUsdc = usdc.balanceOf(treasury) - treasuryBefore;

        assertEq(hostUsdc + shareholderUsdc + treasuryUsdc, amountUsdc);
        assertEq(usdc.balanceOf(address(router)), 0);
        if (!hasShareholders) {
            assertEq(shareholderUsdc, 0);
        }
    }
}
