// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IEIP3009
/// @notice Minimal interface for Circle USDC EIP-3009 transfer-with-authorization.
interface IEIP3009 {
    /// @notice Emitted when an EIP-3009 authorization nonce is consumed.
    /// @param authorizer The address that signed the authorization.
    /// @param nonce The unique 32-byte nonce that was used.
    event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce);

    /// @notice Receive a transfer with a signed EIP-3009 authorization from the payer.
    /// @dev Must be called by `to` (`msg.sender == to`) to prevent front-running.
    /// @param from Payer's address (authorizer).
    /// @param to Payee's address (must equal `msg.sender`).
    /// @param value Amount of tokens to transfer.
    /// @param validAfter Timestamp after which the authorization is valid (exclusive).
    /// @param validBefore Timestamp before which the authorization is valid (exclusive).
    /// @param nonce Unique 32-byte nonce to prevent replay attacks.
    /// @param v Recovery byte of the ECDSA signature.
    /// @param r First 32 bytes of the ECDSA signature.
    /// @param s Second 32 bytes of the ECDSA signature.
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
    ) external;

    /// @notice Returns whether a given authorization nonce has already been used.
    /// @param authorizer Payer's address.
    /// @param nonce Unique 32-byte authorization nonce.
    /// @return True if the nonce has been used, false otherwise.
    function authorizationState(address authorizer, bytes32 nonce) external view returns (bool);

    /// @notice Returns the EIP-712 domain separator used for signature verification.
    /// @return The 32-byte EIP-712 domain separator.
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}
