// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IEIP3009} from "./interfaces/IEIP3009.sol";
import {INodeRegistryAndVault} from "./interfaces/INodeRegistryAndVault.sol";
import {INodeRevenueToken} from "./interfaces/INodeRevenueToken.sol";

/// @title ComputeLeaseManager
/// @notice Hourly dedicated GPU leasing escrow and epoch-checkpoint settlement module for Compute402.
/// @dev Streams 70/25/5 USDC splits (or 95/0/5 when `totalSupply() == 0`) per settled epoch directly into the
///      shared `NodeRevenueToken` O(1) dividend pool and `NodeRegistryAndVault` milestone vesting + 3-strike
///      slashing engine. Supports configurable `epochDuration` (10s on Fuji live demo vs. 15m mainnet checkpoints).
contract ComputeLeaseManager is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Thrown when a required address argument is the zero address.
    error ZeroAddress();

    /// @notice Thrown when a required numeric parameter is zero.
    error ZeroAmount();

    /// @notice Thrown when `leaseId` is `bytes32(0)`.
    error InvalidLeaseId();

    /// @notice Thrown when `hoursCount` is zero or exceeds `MAX_HOURS`.
    error InvalidHoursCount();

    /// @notice Thrown when `workloadType` is empty.
    error EmptyWorkloadType();

    /// @notice Thrown when `epochDuration` lies outside `[MIN_EPOCH_DURATION, MAX_EPOCH_DURATION]`.
    error InvalidEpochDuration();

    /// @notice Thrown when `heartbeatGrace` is zero or exceeds `MAX_HEARTBEAT_GRACE`.
    error InvalidHeartbeatGrace();

    /// @notice Thrown when targeting a `nodeId` that has not been registered.
    error NodeNotFound();

    /// @notice Thrown when targeting a node that is inactive or slashed.
    error NodeNotActive();

    /// @notice Thrown when a node has not configured a valid hourly USDC lease rate.
    error HourlyRateNotSet();

    /// @notice Thrown when attempting to create a lease with an existing `leaseId`.
    error LeaseAlreadyExists();

    /// @notice Thrown when operating on a lease whose status is not `Active`.
    error LeaseNotActive();

    /// @notice Thrown when caller is not authorized to settle an epoch or cancel a lease.
    error Unauthorized();

    /// @notice Thrown when `telemetryHash` is `bytes32(0)`.
    error EmptyTelemetryHash();

    /// @notice Thrown when attempting to settle an epoch before `lastEpochSettledAt + epochDuration`.
    error EpochNotReady();

    /// @notice Thrown when attempting to terminate a lease before the heartbeat grace window has elapsed.
    error HeartbeatGraceNotElapsed();

    /// @notice Basis-point denominator (100% = 10,000 bps).
    uint256 public constant BPS_DENOMINATOR = 10_000;

    /// @notice Baseline host revenue share when shareholders are present (70%).
    uint256 public constant HOST_SPLIT_BPS = 7_000;

    /// @notice Revenue token shareholder split when `totalSupply() > 0` (25%).
    uint256 public constant SHAREHOLDER_SPLIT_BPS = 2_500;

    /// @notice Protocol treasury fee split (5%).
    uint256 public constant TREASURY_SPLIT_BPS = 500;

    /// @notice Number of settlement checkpoints per leased hour (4 x 15m mainnet / 4 x 10s Fuji demo).
    uint256 public constant EPOCHS_PER_HOUR = 4;

    /// @notice Minimum configurable epoch duration in seconds (5s).
    uint256 public constant MIN_EPOCH_DURATION = 5;

    /// @notice Maximum configurable epoch duration in seconds (3600s = 1h).
    uint256 public constant MAX_EPOCH_DURATION = 3_600;

    /// @notice Maximum configurable heartbeat grace window in seconds (900s = 15m).
    uint256 public constant MAX_HEARTBEAT_GRACE = 900;

    /// @notice Maximum lease duration per booking in hours (168h = 7 days).
    uint256 public constant MAX_HOURS = 168;

    /// @notice Strict one-way lifecycle status for a dedicated GPU lease.
    enum LeaseStatus {
        None,
        Active,
        Completed,
        TerminatedRefunded
    }

    /// @notice Full state for a single escrowed hourly GPU lease.
    struct Lease {
        bytes32 leaseId;
        uint256 nodeId;
        address renter;
        uint256 totalEpochs;
        uint256 settledEpochs;
        uint256 pricePerEpoch;
        uint256 totalLockedUsdc;
        uint256 startedAt;
        uint256 lastEpochSettledAt;
        string workloadType;
        LeaseStatus status;
    }

    /// @notice Circle USDC (or MockUSDC) settlement token.
    IERC20 public immutable usdc;

    /// @notice Compute node registry and collateral vault.
    INodeRegistryAndVault public immutable registry;

    /// @notice Protocol treasury receiving the 5% settlement split.
    address public treasury;

    /// @notice Epoch checkpoint duration in seconds (`10s` on Fuji demo, `900s` on mainnet).
    uint256 public epochDuration;

    /// @notice Additional grace window in seconds after `epochDuration` before permissionless termination.
    uint256 public heartbeatGrace;

    /// @notice Authorized settlement relayers/operators permitted to call `settleEpoch` on behalf of hosts.
    mapping(address => bool) public authorizedOperators;

    /// @dev Internal storage mapping from unique `leaseId` to `Lease`.
    mapping(bytes32 => Lease) internal _leases;

    /// @notice Emitted when `epochDuration` is updated by the owner.
    event EpochDurationUpdated(uint256 oldDuration, uint256 newDuration);

    /// @notice Emitted when `heartbeatGrace` is updated by the owner.
    event HeartbeatGraceUpdated(uint256 oldGrace, uint256 newGrace);

    /// @notice Emitted when `treasury` is updated by the owner.
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);

    /// @notice Emitted when an operator's settlement authorization changes.
    event OperatorUpdated(address indexed operator, bool approved);

    /// @notice Emitted when a renter escrows USDC to start a dedicated hourly GPU lease.
    event LeaseCreated(
        bytes32 indexed leaseId,
        uint256 indexed nodeId,
        address indexed renter,
        uint256 totalEpochs,
        uint256 totalLockedUsdc,
        string workloadType
    );

    /// @notice Emitted when a lease epoch checkpoint is settled and split 70/25/5 (or 95/0/5).
    event EpochSettled(
        bytes32 indexed leaseId,
        uint256 indexed nodeId,
        uint256 epochIndex,
        uint256 amountUsdc,
        bytes32 telemetryHash
    );

    /// @notice Emitted when all epochs of a lease finish settling.
    event LeaseCompleted(
        bytes32 indexed leaseId,
        uint256 indexed nodeId,
        address indexed renter,
        uint256 totalEpochs,
        uint256 totalSettledUsdc
    );

    /// @notice Emitted when a missed heartbeat triggers load-shedding termination, 100% unspent refund, and a strike.
    event LeaseTerminatedAndRefunded(
        bytes32 indexed leaseId,
        uint256 indexed nodeId,
        address indexed renter,
        uint256 unspentEpochs,
        uint256 refundUsdc
    );

    /// @notice Emitted when a renter voluntarily stops a lease early without penalizing the host.
    event LeaseCancelledEarly(
        bytes32 indexed leaseId,
        uint256 indexed nodeId,
        address indexed renter,
        uint256 unspentEpochs,
        uint256 refundUsdc
    );

    /// @notice Initializes the lease manager with USDC, registry, treasury, epoch duration, and heartbeat grace.
    /// @param usdc_ Circle USDC (or MockUSDC) contract address.
    /// @param registry_ Address of `NodeRegistryAndVault`.
    /// @param treasury_ Protocol treasury recipient address.
    /// @param initialEpochDuration_ Initial epoch interval in seconds (`5..3600`, e.g., `10` on Fuji).
    /// @param initialHeartbeatGrace_ Initial grace period in seconds (`1..900`, e.g., `6` on Fuji).
    constructor(
        address usdc_,
        address registry_,
        address treasury_,
        uint256 initialEpochDuration_,
        uint256 initialHeartbeatGrace_
    ) Ownable(msg.sender) {
        if (usdc_ == address(0) || registry_ == address(0) || treasury_ == address(0)) {
            revert ZeroAddress();
        }
        if (initialEpochDuration_ < MIN_EPOCH_DURATION || initialEpochDuration_ > MAX_EPOCH_DURATION) {
            revert InvalidEpochDuration();
        }
        if (initialHeartbeatGrace_ == 0 || initialHeartbeatGrace_ > MAX_HEARTBEAT_GRACE) {
            revert InvalidHeartbeatGrace();
        }

        usdc = IERC20(usdc_);
        registry = INodeRegistryAndVault(registry_);
        treasury = treasury_;
        epochDuration = initialEpochDuration_;
        heartbeatGrace = initialHeartbeatGrace_;
    }

    /// @notice Updates `epochDuration` (bounds `5s..3600s`).
    function setEpochDuration(uint256 newDuration) external onlyOwner {
        if (newDuration < MIN_EPOCH_DURATION || newDuration > MAX_EPOCH_DURATION) {
            revert InvalidEpochDuration();
        }
        uint256 oldDuration = epochDuration;
        epochDuration = newDuration;
        emit EpochDurationUpdated(oldDuration, newDuration);
    }

    /// @notice Updates `heartbeatGrace` (bounds `1s..900s`).
    function setHeartbeatGrace(uint256 newGrace) external onlyOwner {
        if (newGrace == 0 || newGrace > MAX_HEARTBEAT_GRACE) {
            revert InvalidHeartbeatGrace();
        }
        uint256 oldGrace = heartbeatGrace;
        heartbeatGrace = newGrace;
        emit HeartbeatGraceUpdated(oldGrace, newGrace);
    }

    /// @notice Updates the protocol treasury address receiving the 5% epoch fee split.
    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();
        address oldTreasury = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(oldTreasury, newTreasury);
    }

    /// @notice Grants or revokes settlement relayer permissions for `operator`.
    function setAuthorizedOperator(address operator, bool approved) external onlyOwner {
        if (operator == address(0)) revert ZeroAddress();
        authorizedOperators[operator] = approved;
        emit OperatorUpdated(operator, approved);
    }

    /// @notice Returns the complete `Lease` struct for `leaseId`.
    function getLease(bytes32 leaseId) external view returns (Lease memory) {
        return _leases[leaseId];
    }

    /// @notice Alias returning the complete `Lease` struct for `leaseId`.
    function leases(bytes32 leaseId) external view returns (Lease memory) {
        return _leases[leaseId];
    }

    /// @notice Creates an escrowed hourly GPU lease via standard ERC-20 `transferFrom`.
    /// @param leaseId Unique non-zero lease identifier.
    /// @param nodeId Active compute node identifier with non-zero hourly rate.
    /// @param hoursCount Number of hours to lease (`1..MAX_HOURS`, each hour = 4 epochs).
    /// @param workloadType Human-readable workload preset (e.g., `"PyTorch LoRA Fine-Tune"`).
    function createLease(bytes32 leaseId, uint256 nodeId, uint256 hoursCount, string calldata workloadType)
        external
        nonReentrant
    {
        uint256 totalCost = _createLeaseState(leaseId, nodeId, hoursCount, workloadType, msg.sender);
        usdc.safeTransferFrom(msg.sender, address(this), totalCost);
    }

    /// @notice Gaslessly creates an escrowed hourly GPU lease using a renter-signed EIP-3009 authorization.
    function createLeaseWithAuthorization(
        bytes32 leaseId,
        uint256 nodeId,
        uint256 hoursCount,
        string calldata workloadType,
        address renter,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        uint256 totalCost = _createLeaseState(leaseId, nodeId, hoursCount, workloadType, renter);
        IEIP3009(address(usdc))
            .receiveWithAuthorization(renter, address(this), totalCost, validAfter, validBefore, nonce, v, r, s);
    }

    /// @notice Settles the next completed epoch checkpoint, distributing 70/25/5 (or 95/0/5) USDC splits
    ///         and crediting `NodeRegistryAndVault.recordSuccess` for milestone vesting and reputation.
    /// @param leaseId Active lease identifier.
    /// @param telemetryHash Non-zero keccak256 commitment to the container telemetry/checkpoint snapshot.
    function settleEpoch(bytes32 leaseId, bytes32 telemetryHash) external nonReentrant {
        Lease storage lease = _leases[leaseId];
        if (lease.status != LeaseStatus.Active) revert LeaseNotActive();
        if (telemetryHash == bytes32(0)) revert EmptyTelemetryHash();
        if (lease.settledEpochs >= lease.totalEpochs) revert LeaseNotActive();
        if (block.timestamp < lease.lastEpochSettledAt + epochDuration) revert EpochNotReady();

        uint256 nodeId = lease.nodeId;
        (address host, address revenueToken,) = registry.getNodeExecutionInfo(nodeId);
        if (msg.sender != host && msg.sender != owner() && !authorizedOperators[msg.sender]) {
            revert Unauthorized();
        }

        // Effects (CEI): advance epoch state before external registry/token transfers.
        uint256 epochIndex = lease.settledEpochs + 1;
        lease.settledEpochs = epochIndex;
        lease.lastEpochSettledAt = block.timestamp;

        bool completed = (epochIndex == lease.totalEpochs);
        if (completed) {
            lease.status = LeaseStatus.Completed;
        }

        uint256 amount = lease.pricePerEpoch;
        uint256 treasuryUsdc = (amount * TREASURY_SPLIT_BPS) / BPS_DENOMINATOR;
        uint256 shareholderUsdc =
            INodeRevenueToken(revenueToken).totalSupply() > 0 ? (amount * SHAREHOLDER_SPLIT_BPS) / BPS_DENOMINATOR : 0;
        uint256 hostUsdc = amount - treasuryUsdc - shareholderUsdc;

        emit EpochSettled(leaseId, nodeId, epochIndex, amount, telemetryHash);
        if (completed) {
            emit LeaseCompleted(leaseId, nodeId, lease.renter, lease.totalEpochs, lease.totalLockedUsdc);
        }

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

    /// @notice Permissionlessly terminates an active lease whose node missed its epoch settlement + heartbeat grace
    ///         window, refunding 100% of unspent epochs to `renter` and recording a failure strike on the node.
    /// @param leaseId Stalled active lease identifier.
    function terminateAndRefund(bytes32 leaseId) external nonReentrant {
        Lease storage lease = _leases[leaseId];
        if (lease.status != LeaseStatus.Active) revert LeaseNotActive();
        if (block.timestamp <= lease.lastEpochSettledAt + epochDuration + heartbeatGrace) {
            revert HeartbeatGraceNotElapsed();
        }

        uint256 nodeId = lease.nodeId;
        address renter = lease.renter;
        uint256 unspentEpochs = lease.totalEpochs - lease.settledEpochs;
        uint256 refundUsdc = unspentEpochs * lease.pricePerEpoch;

        // Effects (CEI): finalize lease status before external calls.
        lease.status = LeaseStatus.TerminatedRefunded;

        emit LeaseTerminatedAndRefunded(leaseId, nodeId, renter, unspentEpochs, refundUsdc);

        registry.recordFailure(nodeId);
        if (refundUsdc > 0) {
            usdc.safeTransfer(renter, refundUsdc);
        }
    }

    /// @notice Allows the renter to voluntarily end an active lease early and reclaim all remaining unstarted epochs
    ///         without penalizing the host (`recordFailure` is NOT called).
    /// @param leaseId Active lease identifier owned by `msg.sender`.
    function cancelEarly(bytes32 leaseId) external nonReentrant {
        Lease storage lease = _leases[leaseId];
        if (lease.status != LeaseStatus.Active) revert LeaseNotActive();
        if (msg.sender != lease.renter) revert Unauthorized();

        uint256 nodeId = lease.nodeId;
        address renter = lease.renter;
        uint256 unspentEpochs = lease.totalEpochs - lease.settledEpochs;
        uint256 refundUsdc = unspentEpochs * lease.pricePerEpoch;

        // Effects (CEI): finalize lease status prior to refunding USDC.
        lease.status = LeaseStatus.TerminatedRefunded;

        emit LeaseCancelledEarly(leaseId, nodeId, renter, unspentEpochs, refundUsdc);

        if (refundUsdc > 0) {
            usdc.safeTransfer(renter, refundUsdc);
        }
    }

    /// @dev Validates lease inputs, verifies node status & hourly rate, stores `Lease`, and returns `totalCost`.
    function _createLeaseState(
        bytes32 leaseId,
        uint256 nodeId,
        uint256 hoursCount,
        string calldata workloadType,
        address renter
    ) private returns (uint256 totalCost) {
        if (renter == address(0)) revert ZeroAddress();
        if (leaseId == bytes32(0)) revert InvalidLeaseId();
        if (hoursCount == 0 || hoursCount > MAX_HOURS) revert InvalidHoursCount();
        if (bytes(workloadType).length == 0) revert EmptyWorkloadType();
        if (_leases[leaseId].status != LeaseStatus.None) revert LeaseAlreadyExists();

        (address host,, bool isActive) = registry.getNodeExecutionInfo(nodeId);
        if (host == address(0)) revert NodeNotFound();
        if (!isActive) revert NodeNotActive();

        uint256 hourlyRate = registry.getHourlyRate(nodeId);
        uint256 pricePerEpoch = hourlyRate / EPOCHS_PER_HOUR;
        if (hourlyRate == 0 || pricePerEpoch == 0) revert HourlyRateNotSet();

        uint256 totalEpochs = hoursCount * EPOCHS_PER_HOUR;
        totalCost = pricePerEpoch * totalEpochs;

        _leases[leaseId] = Lease({
            leaseId: leaseId,
            nodeId: nodeId,
            renter: renter,
            totalEpochs: totalEpochs,
            settledEpochs: 0,
            pricePerEpoch: pricePerEpoch,
            totalLockedUsdc: totalCost,
            startedAt: block.timestamp,
            lastEpochSettledAt: block.timestamp,
            workloadType: workloadType,
            status: LeaseStatus.Active
        });

        emit LeaseCreated(leaseId, nodeId, renter, totalEpochs, totalCost, workloadType);
    }
}
