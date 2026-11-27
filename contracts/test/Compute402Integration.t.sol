// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {NodeRevenueToken} from "../src/NodeRevenueToken.sol";
import {NodeRegistryAndVault} from "../src/NodeRegistryAndVault.sol";
import {Compute402Router} from "../src/Compute402Router.sol";

/// @title Compute402IntegrationTest
/// @notice Full 4-Act stage demo replay, adversarial attack simulation, and global multi-contract
///         USDC/AVAX conservation test suite wired against all 4 production Compute402 contracts.
contract Compute402IntegrationTest is Test {
    MockUSDC internal usdc;
    NodeRegistryAndVault internal registry;
    Compute402Router internal router;

    address internal treasury;
    address internal relayer;
    address internal keeper;
    address internal observer;
    address internal attacker;
    address internal alice;
    address internal bob;
    address internal charlie;

    uint256 internal hostAPk;
    address internal hostA;

    uint256 internal hostBPk;
    address internal hostB;

    uint256 internal agentPk;
    address internal agent;

    uint256 internal constant MIN_BOND = 0.2 ether;
    uint64 internal constant DEMO_TTL = 8;
    uint256 internal constant MAX_SHARES = 100e18;
    uint256 internal constant SHARE_PRICE_USDC = 1e6; // $1 per 1e18 whole share
    uint256 internal constant TARGET_REVENUE_USDC = 8_000; // $0.008 gross protocol revenue for 100% vest
    uint256 internal constant INFERENCE_PRICE = 2_000; // $0.002 USDC per inference

    uint256 internal totalMintedUsdc;
    uint256 internal totalInitialAvax;

    function setUp() public {
        vm.warp(1_700_000_000);

        treasury = makeAddr("treasury");
        relayer = makeAddr("relayer");
        keeper = makeAddr("keeper");
        observer = makeAddr("observer");
        attacker = makeAddr("attacker");
        alice = makeAddr("alice");
        bob = makeAddr("bob");
        charlie = makeAddr("charlie");

        hostAPk = 0xA001;
        hostA = vm.addr(hostAPk);

        hostBPk = 0xB002;
        hostB = vm.addr(hostBPk);

        agentPk = 0xA6E17;
        agent = vm.addr(agentPk);

        // Deal tracked AVAX balances (agent intentionally starts with 0 AVAX to prove gasless EIP-3009 flow)
        _dealTrackedAvax(hostA, 10 ether);
        _dealTrackedAvax(hostB, 10 ether);
        _dealTrackedAvax(relayer, 1 ether);
        _dealTrackedAvax(keeper, 1 ether);
        _dealTrackedAvax(observer, 1 ether);
        _dealTrackedAvax(attacker, 1 ether);
        _dealTrackedAvax(alice, 1 ether);
        _dealTrackedAvax(bob, 1 ether);
        _dealTrackedAvax(charlie, 1 ether);

        usdc = new MockUSDC();
        registry = new NodeRegistryAndVault(address(usdc), treasury, MIN_BOND);
        router = new Compute402Router(address(usdc), address(registry), treasury, DEMO_TTL);
        registry.setRouter(address(router));
    }

    /*//////////////////////////////////////////////////////////////
                       SIGNING & PROTOCOL HELPERS
    //////////////////////////////////////////////////////////////*/

    function _dealTrackedAvax(address account, uint256 amount) internal {
        vm.deal(account, amount);
        totalInitialAvax += amount;
    }

    function _mintTrackedUsdc(address account, uint256 amount) internal {
        usdc.mint(account, amount);
        totalMintedUsdc += amount;
    }

    function _signReceiveWithAuthorization(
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

    function _signDeliveryAck(uint256 signerPk, bytes32 requestId, bytes32 responseHash, uint256 nodeId)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = router.hashDeliveryAck(requestId, responseHash, nodeId);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _registerStageNodes() internal returns (uint256 nodeA, uint256 nodeB) {
        vm.prank(hostA);
        nodeA = registry.registerNode{value: MIN_BOND}(
            "https://node-a.compute402.dev|GIKI-RTX4060-Hostel11",
            "Compute402 GIKI-4060",
            "G4060",
            MAX_SHARES,
            SHARE_PRICE_USDC,
            TARGET_REVENUE_USDC
        );

        vm.prank(hostB);
        nodeB = registry.registerNode{value: MIN_BOND}(
            "https://node-b.compute402.dev|Islamabad-RTX4090-Backup",
            "Compute402 ISB-4090",
            "ISB4090",
            MAX_SHARES,
            SHARE_PRICE_USDC,
            TARGET_REVENUE_USDC
        );
    }

    function _buyShares(address buyer, uint256 nodeId, uint256 shareAmount) internal {
        uint256 gross = (shareAmount / 1e18) * registry.nodes(nodeId).sharePriceUsdc;
        _mintTrackedUsdc(buyer, gross);
        vm.startPrank(buyer);
        usdc.approve(address(registry), gross);
        registry.buyShares(nodeId, shareAmount);
        vm.stopPrank();
    }

    function _lockGaslessAsRelayer(bytes32 requestId, uint256 nodeId, uint256 amountUsdc, bytes32 nonce) internal {
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        (uint8 v, bytes32 r, bytes32 s) =
            _signReceiveWithAuthorization(agentPk, agent, address(router), amountUsdc, validAfter, validBefore, nonce);

        vm.prank(relayer);
        router.lockEscrowWithAuthorization(
            requestId, nodeId, amountUsdc, agent, validAfter, validBefore, nonce, v, r, s
        );
    }

    function _expectLockGaslessRevertsNotActive(uint256 nodeId, bytes32 requestId, bytes32 nonce) internal {
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        (uint8 v, bytes32 r, bytes32 s) = _signReceiveWithAuthorization(
            agentPk, agent, address(router), INFERENCE_PRICE, validAfter, validBefore, nonce
        );

        vm.prank(relayer);
        vm.expectRevert(Compute402Router.NodeNotActive.selector);
        router.lockEscrowWithAuthorization(
            requestId, nodeId, INFERENCE_PRICE, agent, validAfter, validBefore, nonce, v, r, s
        );
    }

    function _lockStandardAsAgent(bytes32 requestId, uint256 nodeId, uint256 amountUsdc) internal {
        vm.startPrank(agent);
        usdc.approve(address(router), amountUsdc);
        router.lockEscrow(requestId, nodeId, amountUsdc);
        vm.stopPrank();
    }

    function _captureAsRelayer(bytes32 requestId, uint256 nodeId, bytes32 responseHash) internal {
        bytes memory sig = _signDeliveryAck(agentPk, requestId, responseHash, nodeId);
        vm.prank(relayer);
        router.capturePayment(requestId, responseHash, sig);
    }

    /*//////////////////////////////////////////////////////////////
              1. FULL 4-ACT STAGE DEMO END-TO-END REPLAY
    //////////////////////////////////////////////////////////////*/

    function test_Full4ActStageDemo_EndToEnd() public {
        // ── SEED ──
        (uint256 node1, uint256 node2) = _registerStageNodes();
        assertEq(node1, 1);
        assertEq(node2, 2);

        NodeRevenueToken token1 = NodeRevenueToken(payable(registry.nodes(node1).revenueToken));
        NodeRevenueToken token2 = NodeRevenueToken(payable(registry.nodes(node2).revenueToken));

        _buyShares(alice, node1, 60e18); // $60 gross
        _buyShares(bob, node1, 40e18); // $40 gross

        assertEq(usdc.balanceOf(treasury), 2e6);
        assertEq(usdc.balanceOf(address(registry)), 98e6);
        assertEq(registry.nodes(node1).totalRaisedNetUsdc, 98e6);

        // ── ACT 1: Happy Path (Gasless EIP-3009 + EIP-712 Capture + Milestone Vesting) ──
        _mintTrackedUsdc(agent, 1e6); // $1.00 USDC, 0 AVAX, 0 allowance
        assertEq(agent.balance, 0);
        assertEq(usdc.allowance(agent, address(router)), 0);

        {
            bytes32 req1 = keccak256("act1-req-1");
            _lockGaslessAsRelayer(req1, node1, INFERENCE_PRICE, keccak256("act1-nonce-1"));
            _captureAsRelayer(req1, node1, keccak256("valid-llm-answer-1"));

            assertEq(usdc.balanceOf(hostA), 1_400);
            assertEq(usdc.balanceOf(address(token1)), 500);
            assertEq(usdc.balanceOf(treasury), 2e6 + 100);
            assertEq(usdc.balanceOf(address(router)), 0);

            (uint256 alicePendingUsdc,) = token1.pendingDividends(alice);
            (uint256 bobPendingUsdc,) = token1.pendingDividends(bob);
            assertEq(alicePendingUsdc, 300);
            assertEq(bobPendingUsdc, 200);

            assertEq(registry.nodes(node1).completedInferences, 1);
            assertEq(registry.vestedAmount(node1), 24_500_000); // Exact 25% of $98

            // Host A claims vested IPO proceeds ($24.50)
            uint256 hostABeforeClaim = usdc.balanceOf(hostA);
            vm.prank(hostA);
            registry.claimVestedProceeds(node1);
            assertEq(usdc.balanceOf(hostA) - hostABeforeClaim, 24_500_000);
            assertEq(usdc.balanceOf(address(registry)), 73_500_000); // $73.50 unvested
        }

        // ── ACT 2: Load-Shedding Timeout, 100% Refund & Failover to Node B ──
        {
            bytes32 req2 = keccak256("act2-req-timeout-1");
            uint256 agentUsdcBeforeLock = usdc.balanceOf(agent);
            _lockGaslessAsRelayer(req2, node1, INFERENCE_PRICE, keccak256("act2-nonce-timeout-1"));
            assertEq(usdc.balanceOf(agent), agentUsdcBeforeLock - INFERENCE_PRICE);

            // Power drops at GIKI hostel -> warp 8s TTL
            vm.warp(block.timestamp + DEMO_TTL);
            vm.prank(keeper);
            router.refundExpired(req2);

            assertEq(usdc.balanceOf(agent), agentUsdcBeforeLock); // 100% refunded
            assertEq(registry.nodes(node1).consecutiveFailures, 1);

            // SDK automatically fails over to Node 2 (Islamabad-RTX4090-Backup, 0 shareholders)
            bytes32 reqFailover = keccak256("act2-req-failover-node2");
            uint256 treasuryBeforeFailover = usdc.balanceOf(treasury);
            _lockGaslessAsRelayer(reqFailover, node2, INFERENCE_PRICE, keccak256("act2-nonce-failover"));
            _captureAsRelayer(reqFailover, node2, keccak256("valid-node2-failover-answer"));

            assertEq(usdc.balanceOf(hostB), 1_900); // 95%
            assertEq(usdc.balanceOf(treasury) - treasuryBeforeFailover, 100); // 5%
            assertEq(usdc.balanceOf(address(token2)), 0);
        }

        // ── ACT 3: 3-Failure Permissionless Slashing ──
        {
            bytes32 req3 = keccak256("act3-req-timeout-2");
            _lockGaslessAsRelayer(req3, node1, INFERENCE_PRICE, keccak256("act3-nonce-timeout-2"));
            vm.warp(block.timestamp + DEMO_TTL);
            vm.prank(keeper);
            router.refundExpired(req3);

            bytes32 req4 = keccak256("act3-req-timeout-3");
            _lockGaslessAsRelayer(req4, node1, INFERENCE_PRICE, keccak256("act3-nonce-timeout-3"));
            vm.warp(block.timestamp + DEMO_TTL);
            vm.prank(keeper);
            router.refundExpired(req4);

            assertEq(registry.nodes(node1).consecutiveFailures, 3);

            uint256 treasuryAvaxBefore = treasury.balance;
            vm.prank(observer);
            registry.slashNode(node1);

            assertEq(address(token1).balance, 0.09 ether);
            assertEq(treasury.balance - treasuryAvaxBefore, 0.01 ether);

            (, uint256 alicePendingAvax) = token1.pendingDividends(alice);
            (, uint256 bobPendingAvax) = token1.pendingDividends(bob);
            assertEq(alicePendingAvax, 0.054 ether);
            assertEq(bobPendingAvax, 0.036 ether);

            NodeRegistryAndVault.NodeInfo memory slashedInfo = registry.nodes(node1);
            assertFalse(slashedInfo.isActive);
            assertTrue(slashedInfo.isSlashed);
            assertEq(slashedInfo.avaxBond, 0.1 ether);
            assertEq(slashedInfo.remainingUnvestedUsdc, 73_500_000);

            // Locking a new escrow on slashed Node 1 reverts NodeNotActive
            _expectLockGaslessRevertsNotActive(node1, keccak256("act3-blocked-req"), keccak256("act3-blocked-nonce"));
        }

        // ── ACT 4: Sequential Investor Clawback + Clean Host Reactivation (Demo Reset) ──
        {
            uint256 aliceAvaxBefore = alice.balance;
            uint256 aliceUsdcBefore = usdc.balanceOf(alice);
            vm.prank(alice);
            registry.clawbackUnvested(node1, 60e18);

            assertEq(usdc.balanceOf(alice) - aliceUsdcBefore, 44_100_000 + 300);
            assertEq(alice.balance - aliceAvaxBefore, 0.054 ether);

            // Host A cannot reactivate while Bob still holds unburned shares
            vm.prank(hostA);
            vm.expectRevert(NodeRegistryAndVault.PartialClawbackInProgress.selector);
            registry.topUpBondAndReactivate{value: 0.1 ether}(node1);

            uint256 bobAvaxBefore = bob.balance;
            uint256 bobUsdcBefore = usdc.balanceOf(bob);
            vm.prank(bob);
            registry.clawbackUnvested(node1, 40e18);

            assertEq(usdc.balanceOf(bob) - bobUsdcBefore, 29_400_000 + 200);
            assertEq(bob.balance - bobAvaxBefore, 0.036 ether);

            // All pools cleanly drained to zero
            assertEq(token1.totalSupply(), 0);
            assertEq(registry.nodes(node1).remainingUnvestedUsdc, 0);
            assertEq(usdc.balanceOf(address(token1)), 0);
            assertEq(address(token1).balance, 0);
            assertEq(usdc.balanceOf(address(registry)), 0);
            assertEq(usdc.balanceOf(address(router)), 0);

            // Host A tops up 0.1 ether and reactivates Node 1 in 1 transaction
            vm.prank(hostA);
            registry.topUpBondAndReactivate{value: 0.1 ether}(node1);

            NodeRegistryAndVault.NodeInfo memory reactivated = registry.nodes(node1);
            assertTrue(reactivated.isActive);
            assertFalse(reactivated.isSlashed);
            assertEq(reactivated.avaxBond, 0.2 ether);
            assertEq(reactivated.consecutiveFailures, 0);

            // Fresh investor (Charlie) immediately buys shares and Agent runs a fresh inference on Node 1
            _buyShares(charlie, node1, 10e18);
            bytes32 replayReq = keccak256("act4-demo-replay-req");
            _lockGaslessAsRelayer(replayReq, node1, INFERENCE_PRICE, keccak256("act4-replay-nonce"));
            _captureAsRelayer(replayReq, node1, keccak256("replay-inference-answer"));

            (uint256 charliePendingUsdc, uint256 charliePendingAvax) = token1.pendingDividends(charlie);
            assertEq(charliePendingUsdc, 500);
            assertEq(charliePendingAvax, 0);
            assertEq(usdc.balanceOf(address(router)), 0);
        }
    }

    /*//////////////////////////////////////////////////////////////
         2. ADVERSARIAL: GARBAGE HASH & CROSS-REQUEST REPLAY
    //////////////////////////////////////////////////////////////*/

    function test_Attack_GarbageHashAndCrossRequestReplay() public {
        (uint256 node1, uint256 node2) = _registerStageNodes();
        _mintTrackedUsdc(agent, 10_000);

        bytes32 reqA = keccak256("attack-req-A");
        bytes32 reqB = keccak256("attack-req-B");
        _lockStandardAsAgent(reqA, node1, INFERENCE_PRICE);
        _lockStandardAsAgent(reqB, node2, INFERENCE_PRICE);

        bytes32 validHashA = keccak256("valid-response-A");
        bytes32 validHashB = keccak256("valid-response-B");
        bytes memory agentSigA = _signDeliveryAck(agentPk, reqA, validHashA, node1);
        bytes memory agentSigB = _signDeliveryAck(agentPk, reqB, validHashB, node2);

        // 1. Capturing reqA with bytes32(0) reverts EmptyResponseHash
        vm.prank(hostA);
        vm.expectRevert(Compute402Router.EmptyResponseHash.selector);
        router.capturePayment(reqA, bytes32(0), agentSigA);

        // 2. Host A signing DeliveryAck with Host A's own key reverts InvalidDeliveryAck
        bytes memory hostForgedSig = _signDeliveryAck(hostAPk, reqA, validHashA, node1);
        vm.prank(hostA);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(reqA, validHashA, hostForgedSig);

        // 3. Tampering responseHash while reusing Agent's valid signature reverts InvalidDeliveryAck
        vm.prank(hostA);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(reqA, keccak256("tampered-garbage-response"), agentSigA);

        // 4. Replaying Agent's valid signature for reqB (Node 2) against reqA (Node 1) reverts InvalidDeliveryAck
        vm.prank(hostA);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(reqA, validHashB, agentSigB);

        // Also replaying signature for reqA signed for Node 2 against reqA (Node 1) reverts InvalidDeliveryAck
        bytes memory wrongNodeSig = _signDeliveryAck(agentPk, reqA, validHashA, node2);
        vm.prank(hostA);
        vm.expectRevert(Compute402Router.InvalidDeliveryAck.selector);
        router.capturePayment(reqA, validHashA, wrongNodeSig);
    }

    /*//////////////////////////////////////////////////////////////
      3. ADVERSARIAL: EIP-3009 MEMPOOL FRONT-RUN & NONCE REPLAY
    //////////////////////////////////////////////////////////////*/

    function test_Attack_EIP3009MempoolFrontRunAndNonceReplay() public {
        (uint256 node1,) = _registerStageNodes();
        _mintTrackedUsdc(agent, 10_000);

        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("eip3009-single-use-nonce");

        (uint8 v, bytes32 r, bytes32 s) = _signReceiveWithAuthorization(
            agentPk, agent, address(router), INFERENCE_PRICE, validAfter, validBefore, nonce
        );

        // 1. Attacker intercepts signature in mempool and calls usdc.receiveWithAuthorization directly -> reverts CallerNotPayee
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.CallerNotPayee.selector, attacker, address(router)));
        usdc.receiveWithAuthorization(agent, address(router), INFERENCE_PRICE, validAfter, validBefore, nonce, v, r, s);

        // 2. Legitimate relayer locks escrow through router -> succeeds
        vm.prank(relayer);
        router.lockEscrowWithAuthorization(
            keccak256("eip3009-legit-req"), node1, INFERENCE_PRICE, agent, validAfter, validBefore, nonce, v, r, s
        );
        assertTrue(usdc.authorizationState(agent, nonce));

        // 3. Attacker replays the exact same (payer, nonce) signature for a brand-new requestId -> reverts AuthorizationAlreadyUsed
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.AuthorizationAlreadyUsed.selector, agent, nonce));
        router.lockEscrowWithAuthorization(
            keccak256("eip3009-replay-req"), node1, INFERENCE_PRICE, agent, validAfter, validBefore, nonce, v, r, s
        );
    }

    /*//////////////////////////////////////////////////////////////
       4. ADVERSARIAL: OFF-PROTOCOL RUG PULL LEAVES HOST EMPTY
    //////////////////////////////////////////////////////////////*/

    function test_Attack_OffProtocolRugPull_LeavesHostEmptyHanded() public {
        (uint256 node1,) = _registerStageNodes();
        _buyShares(alice, node1, 60e18); // $60 gross
        _buyShares(bob, node1, 40e18); // $40 gross -> $98 net locked in vault

        uint256 hostAInitialAvax = hostA.balance; // 9.8 ether (0.2 ether bonded)
        assertEq(usdc.balanceOf(hostA), 0);

        // Host A serves off-protocol (totalProtocolRevenue == 0) and tries to steal raised IPO funds
        assertEq(registry.nodes(node1).totalProtocolRevenue, 0);
        vm.prank(hostA);
        vm.expectRevert(NodeRegistryAndVault.NothingToClaim.selector);
        registry.claimVestedProceeds(node1);

        // 3 escrows time out on delinquent Node 1
        _mintTrackedUsdc(agent, 10_000);
        for (uint256 i = 0; i < 3; i++) {
            bytes32 reqId = keccak256(abi.encodePacked("rugpull-timeout-", i));
            _lockGaslessAsRelayer(reqId, node1, INFERENCE_PRICE, keccak256(abi.encodePacked("rug-nonce-", i)));
            vm.warp(block.timestamp + DEMO_TTL);
            vm.prank(keeper);
            router.refundExpired(reqId);
        }

        // Permissionless slash punishes Host A by 0.1 AVAX
        vm.prank(observer);
        registry.slashNode(node1);

        // Alice and Bob claw back 100% of the $98 net unvested USDC plus 0.09 AVAX bond compensation
        uint256 aliceAvaxBefore = alice.balance;
        uint256 bobAvaxBefore = bob.balance;

        vm.prank(alice);
        registry.clawbackUnvested(node1, 60e18);
        vm.prank(bob);
        registry.clawbackUnvested(node1, 40e18);

        assertEq(usdc.balanceOf(alice) + usdc.balanceOf(bob), 98e6);
        assertEq((alice.balance - aliceAvaxBefore) + (bob.balance - bobAvaxBefore), 0.09 ether);

        // Mathematical rug-pull deterrence proof: Host A gained $0 USDC and lost 0.1 AVAX of bonded collateral
        assertEq(usdc.balanceOf(hostA), 0);
        assertEq(registry.nodes(node1).avaxBond, 0.1 ether);
        assertEq(hostA.balance, hostAInitialAvax);
        assertEq(usdc.balanceOf(address(registry)), 0);
    }

    /*//////////////////////////////////////////////////////////////
      5. ADVERSARIAL: LATE TRANSFER CANNOT STEAL HISTORICAL REWARDS
    //////////////////////////////////////////////////////////////*/

    function test_Attack_LateShareTransferCannotStealHistoricalDividendsOrSlash() public {
        (uint256 node1,) = _registerStageNodes();
        NodeRevenueToken token1 = NodeRevenueToken(payable(registry.nodes(node1).revenueToken));

        // Alice owns 100% of Node 1 shares (100e18)
        _buyShares(alice, node1, 100e18);
        _mintTrackedUsdc(agent, 1e6);

        // Run 5 captured inferences ($0.002 * 5 = $0.01 gross -> 2_500 micro-USDC to shareholders)
        for (uint256 i = 0; i < 5; i++) {
            bytes32 reqId = keccak256(abi.encodePacked("hist-req-", i));
            _lockGaslessAsRelayer(reqId, node1, INFERENCE_PRICE, keccak256(abi.encodePacked("hist-nonce-", i)));
            _captureAsRelayer(reqId, node1, keccak256(abi.encodePacked("hist-resp-", i)));
        }

        // Trigger 3 timeouts and slash Node 1 -> 0.09 ether slashed AVAX to shareholders
        for (uint256 i = 0; i < 3; i++) {
            bytes32 reqId = keccak256(abi.encodePacked("hist-timeout-", i));
            _lockGaslessAsRelayer(reqId, node1, INFERENCE_PRICE, keccak256(abi.encodePacked("hist-t-nonce-", i)));
            vm.warp(block.timestamp + DEMO_TTL);
            vm.prank(keeper);
            router.refundExpired(reqId);
        }
        vm.prank(observer);
        registry.slashNode(node1);

        // Alice transfers 50% of her shares to Bob AFTER both revenue and slash occurred
        vm.prank(alice);
        token1.transfer(bob, 50e18);

        // Bob must have (0, 0) pending dividends and claiming reverts NothingToClaim
        (uint256 bobUsdc, uint256 bobAvax) = token1.pendingDividends(bob);
        assertEq(bobUsdc, 0);
        assertEq(bobAvax, 0);

        vm.prank(bob);
        vm.expectRevert(NodeRevenueToken.NothingToClaim.selector);
        token1.claimDividends();

        // Alice self-transfers her remaining 50e18 shares to herself; rewards must remain exact (2_500, 0.09 ether)
        vm.prank(alice);
        token1.transfer(alice, 50e18);

        (uint256 aliceUsdc, uint256 aliceAvax) = token1.pendingDividends(alice);
        assertEq(aliceUsdc, 2_500);
        assertEq(aliceAvax, 0.09 ether);
    }

    /*//////////////////////////////////////////////////////////////
          6. GLOBAL MULTI-CONTRACT CONSERVATION INVARIANT
    //////////////////////////////////////////////////////////////*/

    function test_GlobalMultiContractConservationInvariant() public {
        (uint256 node1, uint256 node2) = _registerStageNodes();
        NodeRevenueToken token1 = NodeRevenueToken(payable(registry.nodes(node1).revenueToken));
        NodeRevenueToken token2 = NodeRevenueToken(payable(registry.nodes(node2).revenueToken));

        // 2 investors buy shares on Node 1 & Node 2
        _buyShares(alice, node1, 60e18);
        _buyShares(bob, node1, 40e18);
        _buyShares(alice, node2, 20e18);

        _mintTrackedUsdc(agent, 5e6);

        // 2 standard lockEscrow captures + 2 EIP-3009 captures BEFORE secondary transfer
        for (uint256 i = 0; i < 2; i++) {
            bytes32 stdReq = keccak256(abi.encodePacked("inv-std-pre-", i));
            _lockStandardAsAgent(stdReq, node1, 2_333 + i);
            _captureAsRelayer(stdReq, node1, keccak256(abi.encodePacked("inv-std-pre-resp-", i)));

            bytes32 gaslessReq = keccak256(abi.encodePacked("inv-3009-pre-", i));
            _lockGaslessAsRelayer(gaslessReq, node2, 3_117 + i, keccak256(abi.encodePacked("inv-n-pre-", i)));
            _captureAsRelayer(gaslessReq, node2, keccak256(abi.encodePacked("inv-3009-pre-resp-", i)));
        }

        // Mid-stream secondary ERC-20 transfer (fractional share transfer Alice -> Charlie)
        vm.prank(alice);
        token1.transfer(charlie, 12.5e18);

        // 2 more standard lockEscrow captures + 2 more EIP-3009 captures AFTER secondary transfer
        for (uint256 i = 0; i < 2; i++) {
            bytes32 stdReq = keccak256(abi.encodePacked("inv-std-post-", i));
            _lockStandardAsAgent(stdReq, node2, 1_777 + i);
            _captureAsRelayer(stdReq, node2, keccak256(abi.encodePacked("inv-std-post-resp-", i)));

            bytes32 gaslessReq = keccak256(abi.encodePacked("inv-3009-post-", i));
            _lockGaslessAsRelayer(gaslessReq, node1, 4_009 + i, keccak256(abi.encodePacked("inv-n-post-", i)));
            _captureAsRelayer(gaslessReq, node1, keccak256(abi.encodePacked("inv-3009-post-resp-", i)));
        }

        // 3 timeouts on Node 1 -> slash
        for (uint256 i = 0; i < 3; i++) {
            bytes32 tReq = keccak256(abi.encodePacked("inv-timeout-", i));
            _lockGaslessAsRelayer(tReq, node1, INFERENCE_PRICE, keccak256(abi.encodePacked("inv-t-nonce-", i)));
            vm.warp(block.timestamp + DEMO_TTL);
            vm.prank(keeper);
            router.refundExpired(tReq);
        }
        vm.prank(observer);
        registry.slashNode(node1);

        // Host A claims vested proceeds on Node 1; Host B claims vested proceeds on Node 2
        vm.prank(hostA);
        registry.claimVestedProceeds(node1);
        vm.prank(hostB);
        registry.claimVestedProceeds(node2);

        // Full sequential clawbacks on Node 1 (Alice 47.5e18, Bob 40e18, Charlie 12.5e18)
        vm.prank(alice);
        registry.clawbackUnvested(node1, 47.5e18);
        vm.prank(bob);
        registry.clawbackUnvested(node1, 40e18);
        vm.prank(charlie);
        registry.clawbackUnvested(node1, 12.5e18);

        // Alice claims Node 2 dividends as well
        vm.prank(alice);
        token2.claimDividends();

        // Exact global USDC conservation across all actors + all 4 contracts
        uint256 actorUsdcSum = usdc.balanceOf(treasury) + usdc.balanceOf(relayer) + usdc.balanceOf(keeper)
            + usdc.balanceOf(observer) + usdc.balanceOf(attacker) + usdc.balanceOf(alice) + usdc.balanceOf(bob)
            + usdc.balanceOf(charlie) + usdc.balanceOf(hostA) + usdc.balanceOf(hostB) + usdc.balanceOf(agent);

        uint256 contractUsdcSum = usdc.balanceOf(address(router)) + usdc.balanceOf(address(registry))
            + usdc.balanceOf(address(token1)) + usdc.balanceOf(address(token2));

        assertEq(usdc.balanceOf(address(router)), 0);
        assertEq(actorUsdcSum + contractUsdcSum, totalMintedUsdc);

        // Exact global AVAX conservation across all actors + registry + token1 + token2
        uint256 actorAvaxSum = treasury.balance + relayer.balance + keeper.balance + observer.balance + attacker.balance
            + alice.balance + bob.balance + charlie.balance + hostA.balance + hostB.balance + agent.balance;

        uint256 contractAvaxSum = address(registry).balance + address(token1).balance + address(token2).balance;

        assertEq(address(router).balance, 0);
        assertEq(actorAvaxSum + contractAvaxSum, totalInitialAvax);
    }
}
