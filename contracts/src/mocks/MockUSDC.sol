// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IEIP3009} from "../interfaces/IEIP3009.sol";

/// @title MockUSDC
/// @notice Circle-accurate mock USDC token implementing EIP-3009 `receiveWithAuthorization`
///         with the exact EIP-712 domain ("USD Coin", version "2") used by official Circle Fuji USDC.
contract MockUSDC is ERC20, EIP712, IEIP3009 {
    /// @notice EIP-712 typehash for `ReceiveWithAuthorization`.
    bytes32 public constant RECEIVE_WITH_AUTHORIZATION_TYPEHASH = keccak256(
        "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );

    /// @dev Tracks consumed EIP-3009 nonces per authorizer.
    mapping(address => mapping(bytes32 => bool)) private _authorizationStates;

    /// @notice Thrown when `msg.sender` is not the designated `to` payee.
    /// @param caller The actual `msg.sender`.
    /// @param expectedPayee The authorized `to` recipient.
    error CallerNotPayee(address caller, address expectedPayee);

    /// @notice Thrown when `block.timestamp <= validAfter`.
    /// @param currentTime Current block timestamp.
    /// @param validAfter Timestamp after which the authorization becomes valid.
    error AuthorizationNotYetValid(uint256 currentTime, uint256 validAfter);

    /// @notice Thrown when `block.timestamp >= validBefore`.
    /// @param currentTime Current block timestamp.
    /// @param validBefore Timestamp at or after which the authorization is expired.
    error AuthorizationExpired(uint256 currentTime, uint256 validBefore);

    /// @notice Thrown when the `(authorizer, nonce)` pair has already been used.
    /// @param authorizer The payer address.
    /// @param nonce The reused 32-byte nonce.
    error AuthorizationAlreadyUsed(address authorizer, bytes32 nonce);

    /// @notice Thrown when the recovered EIP-712 signer does not match `from`.
    /// @param expectedSigner The `from` address specified in the authorization.
    /// @param recoveredSigner The address recovered from `(v, r, s)`.
    error InvalidSignature(address expectedSigner, address recoveredSigner);

    /// @notice Initializes the mock USDC token with Circle Fuji USDC's exact ERC-20 and EIP-712 domain parameters.
    constructor() ERC20("USD Coin", "USDC") EIP712("USD Coin", "2") {}

    /// @inheritdoc ERC20
    /// @return Always 6 decimals to match Circle USDC.
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// @notice Open mint function for local testing and optional Fuji fallback faucet usage.
    /// @param to Recipient address.
    /// @param amount Amount of USDC (6 decimals) to mint.
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    /// @inheritdoc IEIP3009
    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external override {
        if (msg.sender != to) {
            revert CallerNotPayee(msg.sender, to);
        }
        if (block.timestamp <= validAfter) {
            revert AuthorizationNotYetValid(block.timestamp, validAfter);
        }
        if (block.timestamp >= validBefore) {
            revert AuthorizationExpired(block.timestamp, validBefore);
        }
        if (_authorizationStates[from][nonce]) {
            revert AuthorizationAlreadyUsed(from, nonce);
        }

        bytes32 structHash = keccak256(
            abi.encode(RECEIVE_WITH_AUTHORIZATION_TYPEHASH, from, to, value, validAfter, validBefore, nonce)
        );
        bytes32 digest = _hashTypedDataV4(structHash);
        address signer = ECDSA.recover(digest, v, r, s);
        if (signer != from) {
            revert InvalidSignature(from, signer);
        }

        // CEI: mark authorization nonce consumed before transferring tokens and emitting event.
        _authorizationStates[from][nonce] = true;
        _transfer(from, to, value);
        emit AuthorizationUsed(from, nonce);
    }

    /// @inheritdoc IEIP3009
    function authorizationState(address authorizer, bytes32 nonce) external view override returns (bool) {
        return _authorizationStates[authorizer][nonce];
    }

    /// @inheritdoc IEIP3009
    function DOMAIN_SEPARATOR() external view override returns (bytes32) {
        return _domainSeparatorV4();
    }
}
