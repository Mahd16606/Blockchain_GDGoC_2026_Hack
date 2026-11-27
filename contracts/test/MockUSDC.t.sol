// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockUSDC} from "../src/mocks/MockUSDC.sol";
import {IEIP3009} from "../src/interfaces/IEIP3009.sol";

/// @title MockUSDCTest
/// @notice Unit tests for Circle-accurate EIP-3009 behavior in `MockUSDC`.
contract MockUSDCTest is Test {
    MockUSDC internal usdc;

    uint256 internal payerPrivateKey;
    address internal payer;

    uint256 internal wrongSignerPrivateKey;
    address internal wrongSigner;

    address internal receiver;
    address internal attacker;

    uint256 internal constant PAYMENT_AMOUNT = 2_000; // $0.002 USDC (6 decimals)
    uint256 internal constant INITIAL_BALANCE = 1_000_000; // $1.00 USDC

    function setUp() public {
        usdc = new MockUSDC();

        payerPrivateKey = 0xA11CE;
        payer = vm.addr(payerPrivateKey);

        wrongSignerPrivateKey = 0xB0B;
        wrongSigner = vm.addr(wrongSignerPrivateKey);

        receiver = makeAddr("receiver");
        attacker = makeAddr("attacker");

        vm.warp(1_700_000_000);
        usdc.mint(payer, INITIAL_BALANCE);
    }

    function _signReceiveWithAuthorization(
        uint256 signerPrivateKey,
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
        (v, r, s) = vm.sign(signerPrivateKey, digest);
    }

    function test_DecimalsAndMint() public {
        assertEq(usdc.decimals(), 6);
        assertEq(usdc.name(), "USD Coin");
        assertEq(usdc.symbol(), "USDC");
        assertEq(usdc.balanceOf(payer), INITIAL_BALANCE);

        uint256 extra = 500_000;
        usdc.mint(receiver, extra);
        assertEq(usdc.balanceOf(receiver), extra);

        // Verify EIP-712 domain separator matches Circle Fuji USDC ("USD Coin", "2")
        bytes32 expectedDomainSeparator = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes("USD Coin")),
                keccak256(bytes("2")),
                block.chainid,
                address(usdc)
            )
        );
        assertEq(usdc.DOMAIN_SEPARATOR(), expectedDomainSeparator);
    }

    function test_ReceiveWithAuthorization_HappyPath() public {
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("payment-1");

        (uint8 v, bytes32 r, bytes32 s) =
            _signReceiveWithAuthorization(payerPrivateKey, payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce);

        assertFalse(usdc.authorizationState(payer, nonce));

        vm.expectEmit(true, true, false, false, address(usdc));
        emit IEIP3009.AuthorizationUsed(payer, nonce);

        vm.prank(receiver);
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);

        assertTrue(usdc.authorizationState(payer, nonce));
        assertEq(usdc.balanceOf(payer), INITIAL_BALANCE - PAYMENT_AMOUNT);
        assertEq(usdc.balanceOf(receiver), PAYMENT_AMOUNT);
    }

    function test_ReceiveWithAuthorization_RevertsOnFrontRun() public {
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("payment-frontrun");

        (uint8 v, bytes32 r, bytes32 s) =
            _signReceiveWithAuthorization(payerPrivateKey, payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce);

        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.CallerNotPayee.selector, attacker, receiver));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);

        assertFalse(usdc.authorizationState(payer, nonce));
        assertEq(usdc.balanceOf(receiver), 0);
    }

    function test_ReceiveWithAuthorization_RevertsOnReplay() public {
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("payment-replay");

        (uint8 v, bytes32 r, bytes32 s) =
            _signReceiveWithAuthorization(payerPrivateKey, payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce);

        vm.startPrank(receiver);
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);

        vm.expectRevert(abi.encodeWithSelector(MockUSDC.AuthorizationAlreadyUsed.selector, payer, nonce));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);
        vm.stopPrank();
    }

    function test_ReceiveWithAuthorization_RevertsBeforeValidAfter() public {
        uint256 nowTs = vm.getBlockTimestamp();
        uint256 validAfter = nowTs + 60;
        uint256 validBefore = nowTs + 300;
        bytes32 nonce = keccak256("payment-early");

        (uint8 v, bytes32 r, bytes32 s) =
            _signReceiveWithAuthorization(payerPrivateKey, payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce);

        vm.prank(receiver);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.AuthorizationNotYetValid.selector, nowTs, validAfter));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);

        // Exact boundary: block.timestamp == validAfter must still revert (exclusive bound)
        vm.warp(validAfter);
        vm.prank(receiver);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.AuthorizationNotYetValid.selector, validAfter, validAfter));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);
    }

    function test_ReceiveWithAuthorization_RevertsAtOrAfterValidBefore() public {
        uint256 nowTs = vm.getBlockTimestamp();
        uint256 validAfter = nowTs - 60;
        uint256 validBefore = nowTs + 300;
        bytes32 nonce = keccak256("payment-expired");

        (uint8 v, bytes32 r, bytes32 s) =
            _signReceiveWithAuthorization(payerPrivateKey, payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce);

        // Exact boundary: block.timestamp == validBefore must revert (exclusive bound)
        vm.warp(validBefore);
        vm.prank(receiver);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.AuthorizationExpired.selector, validBefore, validBefore));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);

        // Strictly after validBefore must also revert
        uint256 afterExpiry = validBefore + 1;
        vm.warp(afterExpiry);
        vm.prank(receiver);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.AuthorizationExpired.selector, afterExpiry, validBefore));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);
    }

    function test_ReceiveWithAuthorization_RevertsOnInvalidSigner() public {
        uint256 validAfter = block.timestamp - 1;
        uint256 validBefore = block.timestamp + 300;
        bytes32 nonce = keccak256("payment-bad-signer");

        (uint8 v, bytes32 r, bytes32 s) = _signReceiveWithAuthorization(
            wrongSignerPrivateKey, payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce
        );

        vm.prank(receiver);
        vm.expectRevert(abi.encodeWithSelector(MockUSDC.InvalidSignature.selector, payer, wrongSigner));
        usdc.receiveWithAuthorization(payer, receiver, PAYMENT_AMOUNT, validAfter, validBefore, nonce, v, r, s);
    }
}
