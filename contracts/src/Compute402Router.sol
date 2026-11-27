// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IEIP3009} from "./interfaces/IEIP3009.sol";
import {INodeRegistryAndVault} from "./interfaces/INodeRegistryAndVault.sol";
import {INodeRevenueToken} from "./interfaces/INodeRevenueToken.sol";

/// @title Compute402Router
/// @notice x402 auth-capture USDC escrow router supporting both standard ERC-20 `lockEscrow` and gasless
///         EIP-3009 `lockEscrowWithAuthorization`, EIP-712 `DeliveryAck` capture settlement, and permissionless
///         timeout refunds feeding `NodeRegistryAndVault` reputation and slashing.
contract Compute402Router is Ownable, ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;

    /// @notice Thrown when a required address argument is the zero address.
    error ZeroAddress();

    /// @notice Thrown when a required USDC payment amount is zero.
    error ZeroAmount();

    /// @notice Thrown when `requestId` is `bytes32(0)`.
    error InvalidRequestId();

    /// @notice Thrown when an escrow TTL lies outside `[MIN_TTL, MAX_TTL]`.
    error InvalidTTL();

    /// @notice Thrown when targeting a `nodeId` that has not been registered in the registry.
    error NodeNotFound();

    /// @notice Thrown when attempting to lock an escrow against an inactive or slashed node.
    error NodeNotActive();

    /// @notice Thrown when attempting to lock an escrow with a `requestId` that already exists.
    error RequestAlreadyExists();

    /// @notice Thrown when attempting to capture or refund an escrow whose status is not `Locked`.
    error EscrowNotLocked();

    /// @notice Thrown when attempting to refund an escrow before `expiresAt`.
    error EscrowNotExpired();

    /// @notice Thrown when `capturePayment` is called with `responseHash == bytes32(0)`.
    error EmptyResponseHash();

    /// @notice Thrown when the EIP-712 `DeliveryAck` signature does not recover to `escrow.payer`.
    error InvalidDeliveryAck();

    /// @notice EIP-712 typehash for client-signed inference delivery acknowledgments.
    bytes32 public constant DELIVERY_ACK_TYPEHASH =
        keccak256("DeliveryAck(bytes32 requestId,bytes32 responseHash,uint256 nodeId)");

    /// @notice Basis-point denominator (100% = 10,000 bps).
    uint256 public constant BPS_DENOMINATOR = 10_000;

    /// @notice Baseline host revenue share when shareholders are present (70%).
    uint256 public constant HOST_SPLIT_BPS = 7_000;

    /// @notice Revenue token shareholder split when `totalSupply() > 0` (25%).
    uint256 public constant SHAREHOLDER_SPLIT_BPS = 2_500;

    /// @notice Protocol treasury fee split (5%).
    uint256 public constant TREASURY_SPLIT_BPS = 500;

    /// @notice Minimum configurable escrow timeout in seconds (5s).
    uint64 public constant MIN_TTL = 5;

    /// @notice Maximum configurable escrow timeout in seconds (5m).
    uint64 public constant MAX_TTL = 300;

    /// @notice Strict one-way lifecycle status for an x402 compute escrow.
    enum EscrowStatus {
        None,
        Locked,
        Captured,
        Refunded
    }

    /// @notice Storage layout for a single escrowed inference request.
    struct Escrow {
        address payer;
        uint256 nodeId;
        uint256 amountUsdc;
        uint64 expiresAt;
        EscrowStatus status;
    }

    /// @notice Circle USDC (or MockUSDC) settlement token.
    IERC20 public immutable usdc;

    /// @notice Compute node registry and collateral vault.
    INodeRegistryAndVault public immutable registry;

    /// @notice Protocol treasury receiving the 5% settlement fee.
    address public treasury;

    /// @notice Active escrow timeout window in seconds applied to new locks.
    uint64 public escrowTTL;

    /// @notice Mapping from unique `requestId` to its `Escrow` state.
    mapping(bytes32 => Escrow) public escrows;

    /// @notice Emitted when the owner updates `escrowTTL`.
    /// @param oldTTL Previous TTL in seconds.
    /// @param newTTL Updated TTL in seconds.
    event EscrowTTLUpdated(uint64 oldTTL, uint64 newTTL);

    /// @notice Emitted when the owner updates the `treasury` recipient.
    /// @param oldTreasury Previous treasury address.
    /// @param newTreasury Updated treasury address.
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);

    /// @notice Emitted when USDC is locked in escrow for an inference request.
    /// @param requestId Unique client/gateway request identifier.
    /// @param nodeId Target compute node identifier.
    /// @param payer Address funding the escrow and authorized to sign `DeliveryAck`.
    /// @param amountUsdc Gross USDC locked (6 decimals).
    /// @param expiresAt Timestamp at or after which `refundExpired` becomes callable.
    /// @param viaEIP3009 True if funded via gasless EIP-3009 `receiveWithAuthorization`.
    event EscrowLocked(
        bytes32 indexed requestId,
        uint256 indexed nodeId,
        address indexed payer,
        uint256 amountUsdc,
        uint64 expiresAt,
        bool viaEIP3009
    );

    /// @notice Emitted when a locked escrow is captured upon valid EIP-712 `DeliveryAck`.
    /// @param requestId Captured request identifier.
    /// @param nodeId Compute node identifier that served the request.
    /// @param responseHash Commitment hash of the delivered inference output.
    /// @param hostUsdc USDC transferred to the node host.
    /// @param shareholderUsdc USDC distributed to `NodeRevenueToken` holders.
    /// @param treasuryUsdc USDC transferred to the protocol treasury.
    event PaymentCaptured(
        bytes32 indexed requestId,
        uint256 indexed nodeId,
        bytes32 responseHash,
        uint256 hostUsdc,
        uint256 shareholderUsdc,
        uint256 treasuryUsdc
    );

    /// @notice Emitted when an expired locked escrow is refunded to `payer`.
    /// @param requestId Refunded request identifier.
    /// @param nodeId Delinquent compute node identifier.
    /// @param payer Escrow payer receiving the 100% USDC refund.
    /// @param amountUsdc Amount of USDC refunded.
    /// @param triggeredBy Caller that permissionlessly triggered the refund.
    event EscrowRefunded(
        bytes32 indexed requestId,
        uint256 indexed nodeId,
        address indexed payer,
        uint256 amountUsdc,
        address triggeredBy
    );

    /// @notice Initializes the router with USDC, `NodeRegistryAndVault`, treasury, and initial escrow TTL.
    /// @param usdc_ Circle USDC (or MockUSDC) token address.
    /// @param registry_ Address of `NodeRegistryAndVault`.
    /// @param treasury_ Protocol fee recipient address.
    /// @param initialTTL_ Initial escrow timeout in seconds (`MIN_TTL..MAX_TTL`).
    constructor(address usdc_, address registry_, address treasury_, uint64 initialTTL_)
        Ownable(msg.sender)
        EIP712("Compute402Router", "1")
    {
        if (usdc_ == address(0) || registry_ == address(0) || treasury_ == address(0)) {
            revert ZeroAddress();
        }
        if (initialTTL_ < MIN_TTL || initialTTL_ > MAX_TTL) revert InvalidTTL();

        usdc = IERC20(usdc_);
        registry = INodeRegistryAndVault(registry_);
        treasury = treasury_;
        escrowTTL = initialTTL_;
    }

    /// @notice Updates the escrow timeout window applied to newly locked requests.
    /// @param newTTL New TTL in seconds (must be within `[MIN_TTL, MAX_TTL]`).
    function setEscrowTTL(uint64 newTTL) external onlyOwner {
        if (newTTL < MIN_TTL || newTTL > MAX_TTL) revert InvalidTTL();

        uint64 oldTTL = escrowTTL;
        escrowTTL = newTTL;
        emit EscrowTTLUpdated(oldTTL, newTTL);
    }

    /// @notice Updates the protocol treasury address receiving the 5% capture split.
    /// @param newTreasury New non-zero treasury address.
    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();

        address oldTreasury = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(oldTreasury, newTreasury);
    }

    /// @notice Returns the EIP-712 domain separator used for `DeliveryAck` verification.
    /// @return The 32-byte EIP-712 domain separator.
    function DOMAIN_SEPARATOR() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    /// @notice Computes the EIP-712 digest that `escrow.payer` signs to acknowledge inference delivery.
    /// @param requestId Unique request identifier of the locked escrow.
    /// @param responseHash Commitment hash of the delivered inference payload.
    /// @param nodeId Compute node identifier bound to the escrow.
    /// @return The 32-byte EIP-712 typed-data digest.
    function hashDeliveryAck(bytes32 requestId, bytes32 responseHash, uint256 nodeId) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(DELIVERY_ACK_TYPEHASH, requestId, responseHash, nodeId)));
    }

    /// @notice Locks USDC in escrow via standard ERC-20 `transferFrom` after prior allowance approval.
    /// @param requestId Unique non-zero request identifier.
    /// @param nodeId Active compute node identifier.
    /// @param amountUsdc Gross USDC amount to lock (6 decimals).
    function lockEscrow(bytes32 requestId, uint256 nodeId, uint256 amountUsdc) external nonReentrant {
        _lockEscrowState(requestId, nodeId, amountUsdc, msg.sender, false);
        usdc.safeTransferFrom(msg.sender, address(this), amountUsdc);
    }

    /// @notice Gaslessly locks USDC in escrow using a payer-signed EIP-3009 `receiveWithAuthorization`.
    /// @dev Enforces `to == address(this)` inside USDC so mempool observers cannot front-run the authorization.
    /// @param requestId Unique non-zero request identifier.
    /// @param nodeId Active compute node identifier.
    /// @param amountUsdc Gross USDC amount to lock (6 decimals).
    /// @param payer Authorizer address funding the escrow and signing `DeliveryAck`.
    /// @param validAfter Timestamp after which the EIP-3009 authorization is valid.
    /// @param validBefore Timestamp before which the EIP-3009 authorization expires.
    /// @param nonce Unique 32-byte EIP-3009 nonce.
    /// @param v ECDSA recovery byte.
    /// @param r ECDSA signature `r` value.
    /// @param s ECDSA signature `s` value.
    function lockEscrowWithAuthorization(
        bytes32 requestId,
        uint256 nodeId,
        uint256 amountUsdc,
        address payer,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        _lockEscrowState(requestId, nodeId, amountUsdc, payer, true);
        IEIP3009(address(usdc))
            .receiveWithAuthorization(payer, address(this), amountUsdc, validAfter, validBefore, nonce, v, r, s);
    }

    /// @notice Captures a locked escrow upon verifying the payer's EIP-712 `DeliveryAck` signature and distributes
    ///         exact 70/25/5 (or 95/0/5 if no shares exist) splits with zero dust left in the router.
    /// @dev Intentionally callable by any relayer while `status == Locked`, even past `expiresAt`, so RPC jitter
    ///      cannot grief a host after the client has already cryptographically signed delivery.
    /// @param requestId Locked request identifier.
    /// @param responseHash Non-zero hash committing to the delivered inference response.
    /// @param clientAckSig EIP-712 `DeliveryAck` signature produced by `escrow.payer`.
    function capturePayment(bytes32 requestId, bytes32 responseHash, bytes calldata clientAckSig)
        external
        nonReentrant
    {
        Escrow storage escrow = escrows[requestId];
        if (escrow.status != EscrowStatus.Locked) revert EscrowNotLocked();
        if (responseHash == bytes32(0)) revert EmptyResponseHash();

        uint256 nodeId = escrow.nodeId;
        uint256 amount = escrow.amountUsdc;

        {
            bytes32 digest = hashDeliveryAck(requestId, responseHash, nodeId);
            (address signer, ECDSA.RecoverError err,) = ECDSA.tryRecover(digest, clientAckSig);
            if (err != ECDSA.RecoverError.NoError || signer != escrow.payer) revert InvalidDeliveryAck();
        }

        // Effects (CEI): mark escrow captured before any external calls.
        escrow.status = EscrowStatus.Captured;

        (address host, address revenueToken,) = registry.getNodeExecutionInfo(nodeId);

        uint256 treasuryUsdc = (amount * TREASURY_SPLIT_BPS) / BPS_DENOMINATOR;
        uint256 shareholderUsdc =
            INodeRevenueToken(revenueToken).totalSupply() > 0 ? (amount * SHAREHOLDER_SPLIT_BPS) / BPS_DENOMINATOR : 0;
        uint256 hostUsdc = amount - treasuryUsdc - shareholderUsdc;

        emit PaymentCaptured(requestId, nodeId, responseHash, hostUsdc, shareholderUsdc, treasuryUsdc);

        registry.recordSuccess(nodeId, amount);

        if (hostUsdc > 0) {
            usdc.safeTransfer(host, hostUsdc);
        }
        if (treasuryUsdc > 0) {
            usdc.safeTransfer(treasury, treasuryUsdc);
        }
        if (shareholderUsdc > 0) {
            usdc.forceApprove(revenueToken, shareholderUsdc);
            INodeRevenueToken(revenueToken).distributeUsdcRevenue(shareholderUsdc);
        }
    }

    /// @notice Permissionlessly refunds an expired locked escrow back to `payer` and records a node failure.
    /// @param requestId Expired locked request identifier.
    function refundExpired(bytes32 requestId) external nonReentrant {
        Escrow storage escrow = escrows[requestId];
        if (escrow.status != EscrowStatus.Locked) revert EscrowNotLocked();
        if (block.timestamp < escrow.expiresAt) revert EscrowNotExpired();

        uint256 nodeId = escrow.nodeId;
        address payer = escrow.payer;
        uint256 amount = escrow.amountUsdc;

        // Effects (CEI): mark escrow refunded prior to external registry and token calls.
        escrow.status = EscrowStatus.Refunded;

        emit EscrowRefunded(requestId, nodeId, payer, amount, msg.sender);

        registry.recordFailure(nodeId);
        usdc.safeTransfer(payer, amount);
    }

    /// @dev Validates lock parameters and active node status, writes `Escrow` storage, and emits `EscrowLocked`.
    function _lockEscrowState(bytes32 requestId, uint256 nodeId, uint256 amountUsdc, address payer, bool viaEIP3009)
        private
    {
        if (payer == address(0)) revert ZeroAddress();
        if (requestId == bytes32(0)) revert InvalidRequestId();
        if (amountUsdc == 0) revert ZeroAmount();
        if (escrows[requestId].status != EscrowStatus.None) revert RequestAlreadyExists();

        (address host,, bool isActive) = registry.getNodeExecutionInfo(nodeId);
        if (host == address(0)) revert NodeNotFound();
        if (!isActive) revert NodeNotActive();

        uint64 expiresAt = uint64(block.timestamp + escrowTTL);
        escrows[requestId] = Escrow({
            payer: payer, nodeId: nodeId, amountUsdc: amountUsdc, expiresAt: expiresAt, status: EscrowStatus.Locked
        });

        emit EscrowLocked(requestId, nodeId, payer, amountUsdc, expiresAt, viaEIP3009);
    }
}
