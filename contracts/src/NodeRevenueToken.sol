// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {INodeRevenueToken} from "./interfaces/INodeRevenueToken.sol";

/// @title NodeRevenueToken
/// @notice Per-node ERC-20 revenue share token with an O(1) dual-asset (USDC + slashed AVAX) dividend accumulator.
/// @dev Uses `ACC_PRECISION = 1e30` with scaled reward debt and sub-wei remainder conservation so that
///      6-decimal USDC micro-payments distribute cleanly across 18-decimal shares and contract solvency
///      (`balance >= sum(pending)`) holds strictly across all transfers, mints, burns, and claims.
contract NodeRevenueToken is ERC20, ReentrancyGuard, INodeRevenueToken {
    using SafeERC20 for IERC20;

    /// @notice Thrown when a required address argument is the zero address.
    error ZeroAddress();

    /// @notice Thrown when a required amount or `msg.value` is zero.
    error ZeroAmount();

    /// @notice Thrown when a caller lacks permission to invoke a restricted function.
    error Unauthorized();

    /// @notice Thrown when attempting to distribute revenue or slashed AVAX while `totalSupply() == 0`.
    error NoSharesMinted();

    /// @notice Thrown when a holder attempts to claim dividends with zero pending USDC and AVAX.
    error NothingToClaim();

    /// @notice Thrown when a native AVAX payout call fails.
    error AvaxTransferFailed();

    /// @notice Thrown when AVAX is sent directly to the contract instead of via `distributeSlashedAvax()`.
    error DirectAvaxNotAllowed();

    /// @notice Thrown when attempting to overwrite an already-configured `leaseManager` address.
    error LeaseManagerAlreadySet();

    /// @notice Fixed-point accumulator precision preventing 6-decimal USDC dust truncation against 18-decimal shares.
    uint256 public constant ACC_PRECISION = 1e30;

    /// @notice Address of the `NodeRegistryAndVault` authorized to mint, burn for clawback, and distribute slashed AVAX.
    address public immutable registry;

    /// @notice Address of the `Compute402Router` authorized to distribute USDC compute revenue.
    address public immutable router;

    /// @notice Address of the `ComputeLeaseManager` authorized to distribute USDC hourly lease revenue.
    address public leaseManager;

    /// @notice USDC ERC-20 token distributed to share holders.
    IERC20 public immutable usdc;

    /// @notice Identifier of the compute node represented by this revenue token.
    uint256 public immutable nodeId;

    /// @notice Cumulative USDC distributed per share, scaled by `ACC_PRECISION`.
    uint256 public accUsdcPerShare;

    /// @notice Cumulative slashed AVAX distributed per share, scaled by `ACC_PRECISION`.
    uint256 public accAvaxPerShare;

    /// @notice Per-account USDC reward debt, scaled by `ACC_PRECISION` (`balance * accUsdcPerShare`).
    mapping(address => uint256) public usdcRewardDebt;

    /// @notice Per-account AVAX reward debt, scaled by `ACC_PRECISION` (`balance * accAvaxPerShare`).
    mapping(address => uint256) public avaxRewardDebt;

    /// @notice Settled, unclaimed whole-unit USDC dividends owed to each account.
    mapping(address => uint256) public unclaimedUsdc;

    /// @notice Settled, unclaimed whole-wei AVAX dividends owed to each account.
    mapping(address => uint256) public unclaimedAvax;

    /// @dev Sub-wei USDC fractional remainder (< `ACC_PRECISION`) preserved across transfers to guarantee <= 1 wei dust/user.
    mapping(address => uint256) private _usdcScaledRemainder;

    /// @dev Sub-wei AVAX fractional remainder (< `ACC_PRECISION`) preserved across transfers to guarantee <= 1 wei dust/user.
    mapping(address => uint256) private _avaxScaledRemainder;

    /// @notice Emitted when the router distributes USDC compute revenue to share holders.
    /// @param nodeId Compute node identifier.
    /// @param amount Amount of USDC distributed (6 decimals).
    /// @param newAccUsdcPerShare Updated `accUsdcPerShare` accumulator value.
    event UsdcRevenueDistributed(uint256 indexed nodeId, uint256 amount, uint256 newAccUsdcPerShare);

    /// @notice Emitted when the registry distributes slashed AVAX collateral to share holders.
    /// @param nodeId Compute node identifier.
    /// @param amount Amount of AVAX distributed (18 decimals).
    /// @param newAccAvaxPerShare Updated `accAvaxPerShare` accumulator value.
    event SlashedAvaxDistributed(uint256 indexed nodeId, uint256 amount, uint256 newAccAvaxPerShare);

    /// @notice Emitted when a holder receives accrued USDC and/or AVAX dividends.
    /// @param nodeId Compute node identifier.
    /// @param holder Recipient address.
    /// @param usdcAmount Amount of USDC paid out.
    /// @param avaxAmount Amount of AVAX paid out.
    event DividendsClaimed(uint256 indexed nodeId, address indexed holder, uint256 usdcAmount, uint256 avaxAmount);

    /// @notice Emitted once when the `ComputeLeaseManager` contract is bound.
    /// @param leaseManager Address of the bound lease manager contract.
    event LeaseManagerSet(address indexed leaseManager);

    /// @dev Restricts access to the configured `registry` contract.
    modifier onlyRegistry() {
        if (msg.sender != registry) revert Unauthorized();
        _;
    }

    /// @dev Restricts access to the configured `router` or `leaseManager` settlement modules.
    modifier onlyAuthorizedSettlement() {
        if (msg.sender != router && (leaseManager == address(0) || msg.sender != leaseManager)) {
            revert Unauthorized();
        }
        _;
    }

    /// @notice Deploys a new per-node revenue share token bound to a registry, router, and USDC contract.
    /// @param name_ ERC-20 token name.
    /// @param symbol_ ERC-20 token symbol.
    /// @param nodeId_ Compute node identifier.
    /// @param registry_ Address of `NodeRegistryAndVault`.
    /// @param router_ Address of `Compute402Router`.
    /// @param usdc_ Address of the USDC token contract.
    constructor(
        string memory name_,
        string memory symbol_,
        uint256 nodeId_,
        address registry_,
        address router_,
        address usdc_
    ) ERC20(name_, symbol_) {
        if (registry_ == address(0) || router_ == address(0) || usdc_ == address(0)) {
            revert ZeroAddress();
        }
        nodeId = nodeId_;
        registry = registry_;
        router = router_;
        usdc = IERC20(usdc_);
    }

    /// @notice Rejects direct native AVAX transfers so all AVAX inflows are properly accounted via `distributeSlashedAvax`.
    receive() external payable {
        revert DirectAvaxNotAllowed();
    }

    /// @inheritdoc INodeRevenueToken
    function setLeaseManager(address leaseManager_) external onlyRegistry {
        if (leaseManager_ == address(0)) revert ZeroAddress();
        if (leaseManager != address(0)) revert LeaseManagerAlreadySet();

        leaseManager = leaseManager_;
        emit LeaseManagerSet(leaseManager_);
    }

    /// @inheritdoc INodeRevenueToken
    function mint(address to, uint256 amount) external onlyRegistry {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        _mint(to, amount);
    }

    /// @inheritdoc INodeRevenueToken
    function distributeUsdcRevenue(uint256 amount) external onlyAuthorizedSettlement nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 supply = totalSupply();
        if (supply == 0) revert NoSharesMinted();

        accUsdcPerShare += (amount * ACC_PRECISION) / supply;
        emit UsdcRevenueDistributed(nodeId, amount, accUsdcPerShare);

        usdc.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @inheritdoc INodeRevenueToken
    function distributeSlashedAvax() external payable onlyRegistry nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        uint256 supply = totalSupply();
        if (supply == 0) revert NoSharesMinted();

        accAvaxPerShare += (msg.value * ACC_PRECISION) / supply;
        emit SlashedAvaxDistributed(nodeId, msg.value, accAvaxPerShare);
    }

    /// @inheritdoc INodeRevenueToken
    function pendingDividends(address user) public view returns (uint256 pendingUsdc, uint256 pendingAvax) {
        uint256 bal = balanceOf(user);

        uint256 accumulatedUsdc = bal * accUsdcPerShare;
        uint256 debtUsdc = usdcRewardDebt[user];
        uint256 newlyAccruedUsdc = accumulatedUsdc > debtUsdc ? accumulatedUsdc - debtUsdc : 0;
        pendingUsdc = unclaimedUsdc[user] + (newlyAccruedUsdc + _usdcScaledRemainder[user]) / ACC_PRECISION;

        uint256 accumulatedAvax = bal * accAvaxPerShare;
        uint256 debtAvax = avaxRewardDebt[user];
        uint256 newlyAccruedAvax = accumulatedAvax > debtAvax ? accumulatedAvax - debtAvax : 0;
        pendingAvax = unclaimedAvax[user] + (newlyAccruedAvax + _avaxScaledRemainder[user]) / ACC_PRECISION;
    }

    /// @inheritdoc INodeRevenueToken
    function claimDividends() external nonReentrant returns (uint256 usdcAmount, uint256 avaxAmount) {
        _settleAccount(msg.sender);

        usdcAmount = unclaimedUsdc[msg.sender];
        avaxAmount = unclaimedAvax[msg.sender];
        if (usdcAmount == 0 && avaxAmount == 0) revert NothingToClaim();

        // CEI: zero unclaimed balances before performing external token / AVAX transfers.
        unclaimedUsdc[msg.sender] = 0;
        unclaimedAvax[msg.sender] = 0;

        emit DividendsClaimed(nodeId, msg.sender, usdcAmount, avaxAmount);

        if (usdcAmount > 0) {
            usdc.safeTransfer(msg.sender, usdcAmount);
        }
        if (avaxAmount > 0) {
            (bool ok,) = payable(msg.sender).call{value: avaxAmount}("");
            if (!ok) revert AvaxTransferFailed();
        }
    }

    /// @inheritdoc INodeRevenueToken
    function burnForClawback(address holder, uint256 amount)
        external
        onlyRegistry
        nonReentrant
        returns (uint256 usdcPaid, uint256 avaxPaid)
    {
        if (holder == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        // `_burn` invokes `_update`, settling pending rewards into `unclaimed*` and syncing debt for remaining shares.
        _burn(holder, amount);

        usdcPaid = unclaimedUsdc[holder];
        avaxPaid = unclaimedAvax[holder];

        if (usdcPaid > 0 || avaxPaid > 0) {
            // CEI: clear unclaimed state before external payouts.
            unclaimedUsdc[holder] = 0;
            unclaimedAvax[holder] = 0;

            emit DividendsClaimed(nodeId, holder, usdcPaid, avaxPaid);

            if (usdcPaid > 0) {
                usdc.safeTransfer(holder, usdcPaid);
            }
            if (avaxPaid > 0) {
                (bool ok,) = payable(holder).call{value: avaxPaid}("");
                if (!ok) revert AvaxTransferFailed();
            }
        }
    }

    /// @inheritdoc INodeRevenueToken
    function totalSupply() public view override(ERC20, INodeRevenueToken) returns (uint256) {
        return super.totalSupply();
    }

    /// @dev Settles newly accrued USDC and AVAX rewards for `account` into `unclaimed*` and advances its reward debt.
    /// @param account Holder address to settle.
    function _settleAccount(address account) internal {
        uint256 bal = balanceOf(account);
        if (bal > 0) {
            uint256 accumulatedUsdc = bal * accUsdcPerShare;
            uint256 debtUsdc = usdcRewardDebt[account];
            if (accumulatedUsdc > debtUsdc) {
                uint256 totalUsdcScaled = (accumulatedUsdc - debtUsdc) + _usdcScaledRemainder[account];
                unclaimedUsdc[account] += totalUsdcScaled / ACC_PRECISION;
                _usdcScaledRemainder[account] = totalUsdcScaled % ACC_PRECISION;
            }
            usdcRewardDebt[account] = accumulatedUsdc;

            uint256 accumulatedAvax = bal * accAvaxPerShare;
            uint256 debtAvax = avaxRewardDebt[account];
            if (accumulatedAvax > debtAvax) {
                uint256 totalAvaxScaled = (accumulatedAvax - debtAvax) + _avaxScaledRemainder[account];
                unclaimedAvax[account] += totalAvaxScaled / ACC_PRECISION;
                _avaxScaledRemainder[account] = totalAvaxScaled % ACC_PRECISION;
            }
            avaxRewardDebt[account] = accumulatedAvax;
        }
    }

    /// @dev Synchronizes `account`'s scaled reward debt to its current share balance and accumulators.
    /// @param account Holder address to sync.
    function _syncDebt(address account) internal {
        uint256 bal = balanceOf(account);
        usdcRewardDebt[account] = bal * accUsdcPerShare;
        avaxRewardDebt[account] = bal * accAvaxPerShare;
    }

    /// @dev Overrides ERC-20 balance transitions to settle rewards before balances change and resync debt afterward.
    ///      Explicitly skips duplicate settle/sync when `to == from` to prevent self-transfer double-counting.
    /// @param from Sender address (or zero on mint).
    /// @param to Recipient address (or zero on burn).
    /// @param value Amount of shares transferred, minted, or burned.
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0)) {
            _settleAccount(from);
        }
        if (to != address(0) && to != from) {
            _settleAccount(to);
        }

        super._update(from, to, value);

        if (from != address(0)) {
            _syncDebt(from);
        }
        if (to != address(0) && to != from) {
            _syncDebt(to);
        }
    }
}
