// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {INodeRegistryAndVault} from "./interfaces/INodeRegistryAndVault.sol";
import {INodeRevenueToken} from "./interfaces/INodeRevenueToken.sol";
import {NodeRevenueToken} from "./NodeRevenueToken.sol";

/// @title NodeRegistryAndVault
/// @notice Compute node registry, AVAX collateral vault, primary IPO share launchpad, milestone-based
///         USDC vesting vault, and permissionless slashing/clawback engine for Compute402.
contract NodeRegistryAndVault is Ownable, ReentrancyGuard, INodeRegistryAndVault {
    using SafeERC20 for IERC20;

    /// @notice Thrown when a required address argument is the zero address.
    error ZeroAddress();

    /// @notice Thrown when a required numeric amount or price parameter is zero.
    error ZeroAmount();

    /// @notice Thrown when the caller is not authorized to invoke a restricted function.
    error Unauthorized();

    /// @notice Thrown when attempting to register a node before `router` has been bound.
    error RouterNotSet();

    /// @notice Thrown when attempting to overwrite an already-configured `router` address.
    error RouterAlreadySet();

    /// @notice Thrown when attempting to overwrite an already-configured `leaseManager` address.
    error LeaseManagerAlreadySet();

    /// @notice Thrown when referencing a `nodeId` that has not been registered.
    error NodeNotFound();

    /// @notice Thrown when an operation requires an active, unslashed node.
    error NodeNotActive();

    /// @notice Thrown when attempting to slash a node that is already in a slashed state.
    error NodeAlreadySlashed();

    /// @notice Thrown when an operation requires the node to currently be slashed.
    error NodeNotSlashed();

    /// @notice Thrown when a node's AVAX bond is below `minBond`.
    error InsufficientBond();

    /// @notice Thrown when registering a node with an empty `metadataURI`.
    error EmptyMetadata();

    /// @notice Thrown when `maxShares` is less than one whole share or not a whole-share multiple.
    error InvalidShareConfig();

    /// @notice Thrown when `buyShares` is called with fewer than 1 whole share or a fractional share amount.
    error InvalidShareAmount();

    /// @notice Thrown when a share purchase would exceed the node's `maxShares` cap.
    error ExceedsMaxShares();

    /// @notice Thrown when a holder attempts to claw back with insufficient share balance or zero supply.
    error InsufficientShares();

    /// @notice Thrown when a host attempts to claim vested proceeds when zero USDC is currently claimable.
    error NothingToClaim();

    /// @notice Thrown when `slashNode` is called before reaching `SLASH_THRESHOLD` consecutive failures.
    error SlashThresholdNotMet();

    /// @notice Thrown when a host attempts to reactivate a partially clawed-back node while shares remain unburned.
    error PartialClawbackInProgress();

    /// @notice Thrown when a native AVAX transfer fails.
    error AvaxTransferFailed();

    /// @notice Thrown when native AVAX is sent directly to the vault outside payable protocol entrypoints.
    error DirectAvaxNotAllowed();

    /// @notice Basis-point denominator (100% = 10,000 bps).
    uint256 public constant BPS_DENOMINATOR = 10_000;

    /// @notice Primary IPO protocol fee in basis points (2%).
    uint256 public constant IPO_FEE_BPS = 200;

    /// @notice Fraction of a node's current AVAX bond slashed on threshold breach (50%).
    uint256 public constant SLASH_BPS = 5_000;

    /// @notice Fraction of slashed AVAX routed to revenue shareholders when shares exist (90%).
    uint256 public constant SLASH_SHAREHOLDER_BPS = 9_000;

    /// @notice Consecutive router-reported inference failures required for permissionless slashing.
    uint8 public constant SLASH_THRESHOLD = 3;

    /// @notice Canonical 18-decimal whole-share unit (`1e18`).
    uint256 public constant SHARE_UNIT = 1e18;

    /// @notice Full lifecycle state for a registered compute node and its IPO/vesting vault.
    struct NodeInfo {
        address host;
        address revenueToken;
        string metadataURI;
        uint256 avaxBond;
        uint256 maxShares;
        uint256 sharesSold;
        uint256 sharePriceUsdc;
        uint256 totalRaisedNetUsdc;
        uint256 hostWithdrawnUsdc;
        uint256 totalProtocolRevenue;
        uint256 targetRevenueForFullVest;
        uint256 completedInferences;
        uint256 remainingUnvestedUsdc;
        uint8 consecutiveFailures;
        bool isActive;
        bool isSlashed;
        bool hasClawbackOccurred;
    }

    /// @notice USDC settlement token (6 decimals).
    IERC20 public immutable usdc;

    /// @notice Protocol treasury receiving IPO fees and treasury slash cuts.
    address public treasury;

    /// @notice One-time bound `Compute402Router` authorized to record inference outcomes.
    address public router;

    /// @notice One-time bound `ComputeLeaseManager` authorized to record hourly lease epoch outcomes.
    address public leaseManager;

    /// @notice Minimum AVAX bond required to register or reactivate a compute node.
    uint256 public minBond;

    /// @notice Next sequential node identifier (1-indexed).
    uint256 public nextNodeId = 1;

    /// @dev Internal registry mapping from `nodeId` to `NodeInfo`, exposed via `nodes(uint256)` and `getNode(uint256)`
    ///      as a single `NodeInfo memory` struct return to avoid solc's 16-slot stack limit without `via_ir`.
    mapping(uint256 => NodeInfo) internal _nodes;

    /// @notice Configured hourly dedicated GPU lease rate per node in 6-decimal USDC (e.g., `400_000` = `$0.40/hr`).
    mapping(uint256 => uint256) public hourlyRatesUsdc;

    /// @notice Emitted once when the `Compute402Router` contract is bound.
    /// @param router Address of the bound router contract.
    event RouterSet(address indexed router);

    /// @notice Emitted once when the `ComputeLeaseManager` contract is bound.
    /// @param leaseManager Address of the bound lease manager contract.
    event LeaseManagerSet(address indexed leaseManager);

    /// @notice Emitted when a node host updates their hourly dedicated GPU lease rate.
    /// @param nodeId Target compute node identifier.
    /// @param oldRateUsdc Previous hourly rate in 6-decimal USDC.
    /// @param newRateUsdc Updated hourly rate in 6-decimal USDC.
    event HourlyRateUpdated(uint256 indexed nodeId, uint256 oldRateUsdc, uint256 newRateUsdc);

    /// @notice Emitted when a new compute node and its `NodeRevenueToken` are registered.
    /// @param nodeId Assigned node identifier.
    /// @param host Address of the node operator.
    /// @param revenueToken Deployed `NodeRevenueToken` address.
    /// @param avaxBond Initial AVAX collateral locked.
    /// @param metadataURI Off-chain/IPFS node endpoint and hardware metadata URI.
    event NodeRegistered(
        uint256 indexed nodeId, address indexed host, address revenueToken, uint256 avaxBond, string metadataURI
    );

    /// @notice Emitted when an investor buys primary-market revenue shares.
    /// @param nodeId Target node identifier.
    /// @param buyer Investor address.
    /// @param shareAmount Shares minted (18 decimals, whole-share multiple).
    /// @param grossUsdc Total USDC paid by the buyer.
    /// @param ipoFeeUsdc Protocol IPO fee sent to `treasury`.
    event SharesPurchased(
        uint256 indexed nodeId, address indexed buyer, uint256 shareAmount, uint256 grossUsdc, uint256 ipoFeeUsdc
    );

    /// @notice Emitted when a host withdraws unlocked milestone-vested IPO proceeds.
    /// @param nodeId Target node identifier.
    /// @param host Node operator receiving the USDC.
    /// @param amountUsdc Amount of vested USDC transferred.
    event VestedProceedsClaimed(uint256 indexed nodeId, address indexed host, uint256 amountUsdc);

    /// @notice Emitted when the router records a completed paid inference for a node.
    /// @param nodeId Target node identifier.
    /// @param grossRevenueUsdc Gross inference payment in USDC.
    /// @param totalProtocolRevenue Updated cumulative gross revenue for vesting calculation.
    /// @param completedInferences Updated lifetime completed inference count.
    event NodeSuccessRecorded(
        uint256 indexed nodeId, uint256 grossRevenueUsdc, uint256 totalProtocolRevenue, uint256 completedInferences
    );

    /// @notice Emitted when the router records a failed/expired inference request for a node.
    /// @param nodeId Target node identifier.
    /// @param consecutiveFailures Updated consecutive failure counter.
    event NodeFailureRecorded(uint256 indexed nodeId, uint8 consecutiveFailures);

    /// @notice Emitted when a node reaching `SLASH_THRESHOLD` failures is slashed.
    /// @param nodeId Slashed node identifier.
    /// @param caller Address that triggered the permissionless slash.
    /// @param slashedAvax Total AVAX deducted from the node's bond.
    /// @param shareholderPoolAvax AVAX routed to `NodeRevenueToken` holders.
    /// @param treasuryAvax AVAX routed to the protocol `treasury`.
    event NodeSlashed(
        uint256 indexed nodeId,
        address indexed caller,
        uint256 slashedAvax,
        uint256 shareholderPoolAvax,
        uint256 treasuryAvax
    );

    /// @notice Emitted when a shareholder burns shares on a slashed node to claw back unvested USDC and dividends.
    /// @param nodeId Slashed node identifier.
    /// @param investor Shareholder burning shares.
    /// @param sharesBurned Exact token amount burned.
    /// @param unvestedUsdcReturned Pro-rata unvested IPO capital returned from the vault.
    /// @param dividendsUsdc Accrued USDC revenue dividends settled from `NodeRevenueToken`.
    /// @param dividendsAvax Accrued slashed AVAX dividends settled from `NodeRevenueToken`.
    event UnvestedClawedBack(
        uint256 indexed nodeId,
        address indexed investor,
        uint256 sharesBurned,
        uint256 unvestedUsdcReturned,
        uint256 dividendsUsdc,
        uint256 dividendsAvax
    );

    /// @notice Emitted when a slashed host tops up its AVAX bond and reactivates the node.
    /// @param nodeId Reactivated node identifier.
    /// @param host Node operator address.
    /// @param newAvaxBond Updated total AVAX bond locked for the node.
    /// @param fullReset True if all prior shares were clawed back and IPO/vesting state was cleanly reset.
    event NodeReactivated(uint256 indexed nodeId, address indexed host, uint256 newAvaxBond, bool fullReset);

    /// @dev Restricts execution to the bound `Compute402Router` or `ComputeLeaseManager` settlement modules.
    modifier onlyAuthorizedSettlement() {
        if (msg.sender != router && (leaseManager == address(0) || msg.sender != leaseManager)) {
            revert Unauthorized();
        }
        _;
    }

    /// @notice Initializes the registry and vault with USDC, protocol treasury, and minimum AVAX bond.
    /// @param usdc_ Circle USDC (or MockUSDC) contract address.
    /// @param treasury_ Protocol fee recipient address.
    /// @param minBond_ Minimum native AVAX collateral required per node.
    constructor(address usdc_, address treasury_, uint256 minBond_) Ownable(msg.sender) {
        if (usdc_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
        if (minBond_ == 0) revert ZeroAmount();

        usdc = IERC20(usdc_);
        treasury = treasury_;
        minBond = minBond_;
    }

    /// @notice Rejects direct AVAX transfers outside `registerNode` and `topUpBondAndReactivate`.
    receive() external payable {
        revert DirectAvaxNotAllowed();
    }

    /// @notice One-time binds the `Compute402Router` contract authorized to report inference outcomes.
    /// @param router_ Address of the deployed `Compute402Router`.
    function setRouter(address router_) external onlyOwner {
        if (router_ == address(0)) revert ZeroAddress();
        if (router != address(0)) revert RouterAlreadySet();

        router = router_;
        emit RouterSet(router_);
    }

    /// @notice One-time binds the `ComputeLeaseManager` contract authorized to report hourly lease outcomes.
    /// @param leaseManager_ Address of the deployed `ComputeLeaseManager`.
    function setLeaseManager(address leaseManager_) external onlyOwner {
        if (leaseManager_ == address(0)) revert ZeroAddress();
        if (leaseManager != address(0)) revert LeaseManagerAlreadySet();

        leaseManager = leaseManager_;
        emit LeaseManagerSet(leaseManager_);

        uint256 count = nextNodeId;
        for (uint256 i = 1; i < count; ++i) {
            INodeRevenueToken(_nodes[i].revenueToken).setLeaseManager(leaseManager_);
        }
    }

    /// @notice Updates the hourly dedicated GPU lease rate (6-decimal USDC) for a node.
    /// @param nodeId Target compute node identifier.
    /// @param rateUsdc New hourly rate in 6-decimal USDC.
    function setHourlyRate(uint256 nodeId, uint256 rateUsdc) external {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();
        if (msg.sender != node.host) revert Unauthorized();

        uint256 oldRate = hourlyRatesUsdc[nodeId];
        hourlyRatesUsdc[nodeId] = rateUsdc;
        emit HourlyRateUpdated(nodeId, oldRate, rateUsdc);
    }

    /// @inheritdoc INodeRegistryAndVault
    function getHourlyRate(uint256 nodeId) external view override returns (uint256) {
        return hourlyRatesUsdc[nodeId];
    }

    /// @notice Updates the minimum AVAX collateral required for future registrations and reactivations.
    /// @param newMinBond New minimum AVAX bond in wei (must be non-zero).
    function setMinBond(uint256 newMinBond) external onlyOwner {
        if (newMinBond == 0) revert ZeroAmount();
        minBond = newMinBond;
    }

    /// @notice Updates the protocol treasury recipient address.
    /// @param newTreasury New treasury address (must be non-zero).
    function setTreasury(address newTreasury) external onlyOwner {
        if (newTreasury == address(0)) revert ZeroAddress();
        treasury = newTreasury;
    }

    /// @notice Registers a new compute node, locks its AVAX bond, and deploys its `NodeRevenueToken`.
    /// @param metadataURI Off-chain/IPFS metadata URI containing endpoint and GPU specs.
    /// @param tokenName ERC-20 name for the node's revenue share token.
    /// @param tokenSymbol ERC-20 symbol for the node's revenue share token.
    /// @param maxShares Maximum shares available for primary sale (whole-share multiple >= `1e18`).
    /// @param sharePriceUsdc Price per `1e18` whole share in 6-decimal USDC.
    /// @param targetRevenueForFullVest Verified gross USDC protocol revenue required for 100% IPO vesting.
    /// @return nodeId Newly assigned sequential node identifier.
    function registerNode(
        string calldata metadataURI,
        string calldata tokenName,
        string calldata tokenSymbol,
        uint256 maxShares,
        uint256 sharePriceUsdc,
        uint256 targetRevenueForFullVest
    ) external payable nonReentrant returns (uint256 nodeId) {
        nodeId = _registerNode(
            metadataURI, tokenName, tokenSymbol, maxShares, sharePriceUsdc, targetRevenueForFullVest, 0
        );
    }

    /// @notice Registers a new compute node with an explicit hourly dedicated GPU lease rate.
    /// @param metadataURI Off-chain/IPFS metadata URI containing endpoint and GPU specs.
    /// @param tokenName ERC-20 name for the node's revenue share token.
    /// @param tokenSymbol ERC-20 symbol for the node's revenue share token.
    /// @param maxShares Maximum shares available for primary sale (whole-share multiple >= `1e18`).
    /// @param sharePriceUsdc Price per `1e18` whole share in 6-decimal USDC.
    /// @param targetRevenueForFullVest Verified gross USDC protocol revenue required for 100% IPO vesting.
    /// @param hourlyRateUsdc Hourly dedicated GPU lease rate in 6-decimal USDC (e.g., `400_000` = `$0.40/hr`).
    /// @return nodeId Newly assigned sequential node identifier.
    function registerNode(
        string calldata metadataURI,
        string calldata tokenName,
        string calldata tokenSymbol,
        uint256 maxShares,
        uint256 sharePriceUsdc,
        uint256 targetRevenueForFullVest,
        uint256 hourlyRateUsdc
    ) external payable nonReentrant returns (uint256 nodeId) {
        nodeId = _registerNode(
            metadataURI, tokenName, tokenSymbol, maxShares, sharePriceUsdc, targetRevenueForFullVest, hourlyRateUsdc
        );
    }

    function _registerNode(
        string calldata metadataURI,
        string calldata tokenName,
        string calldata tokenSymbol,
        uint256 maxShares,
        uint256 sharePriceUsdc,
        uint256 targetRevenueForFullVest,
        uint256 hourlyRateUsdc
    ) private returns (uint256 nodeId) {
        if (router == address(0)) revert RouterNotSet();
        if (msg.value < minBond) revert InsufficientBond();
        if (bytes(metadataURI).length == 0) revert EmptyMetadata();
        if (maxShares < SHARE_UNIT || maxShares % SHARE_UNIT != 0) revert InvalidShareConfig();
        if (sharePriceUsdc == 0 || targetRevenueForFullVest == 0) revert ZeroAmount();

        nodeId = nextNodeId++;
        address revenueToken = _deployRevenueToken(tokenName, tokenSymbol, nodeId);

        {
            NodeInfo storage node = _nodes[nodeId];
            node.host = msg.sender;
            node.revenueToken = revenueToken;
            node.metadataURI = metadataURI;
            node.avaxBond = msg.value;
            node.maxShares = maxShares;
            node.sharePriceUsdc = sharePriceUsdc;
            node.targetRevenueForFullVest = targetRevenueForFullVest;
            node.isActive = true;
        }

        if (hourlyRateUsdc > 0) {
            hourlyRatesUsdc[nodeId] = hourlyRateUsdc;
            emit HourlyRateUpdated(nodeId, 0, hourlyRateUsdc);
        }

        _emitNodeRegistered(nodeId, revenueToken, metadataURI);
    }

    /// @notice Buys whole primary-market revenue shares in an active node, routing 2% to treasury and 98% to the vesting vault.
    /// @param nodeId Target compute node identifier.
    /// @param shareAmount Exact whole-share multiple (`>= 1e18` and `% 1e18 == 0`) to purchase.
    function buyShares(uint256 nodeId, uint256 shareAmount) external nonReentrant {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();
        if (!node.isActive || node.isSlashed) revert NodeNotActive();
        if (shareAmount < SHARE_UNIT || shareAmount % SHARE_UNIT != 0) revert InvalidShareAmount();
        if (node.sharesSold + shareAmount > node.maxShares) revert ExceedsMaxShares();

        uint256 grossUsdc = (shareAmount / SHARE_UNIT) * node.sharePriceUsdc;
        uint256 ipoFeeUsdc = (grossUsdc * IPO_FEE_BPS) / BPS_DENOMINATOR;
        uint256 netUsdc = grossUsdc - ipoFeeUsdc;

        // Effects before external token transfers and share minting (CEI).
        node.sharesSold += shareAmount;
        node.totalRaisedNetUsdc += netUsdc;

        usdc.safeTransferFrom(msg.sender, address(this), grossUsdc);
        if (ipoFeeUsdc > 0) {
            usdc.safeTransfer(treasury, ipoFeeUsdc);
        }
        INodeRevenueToken(node.revenueToken).mint(msg.sender, shareAmount);

        emit SharesPurchased(nodeId, msg.sender, shareAmount, grossUsdc, ipoFeeUsdc);
    }

    /// @notice Calculates cumulative unlocked IPO USDC for a node based on router-verified protocol revenue.
    /// @param nodeId Target compute node identifier.
    /// @return Cumulative vested USDC (capped at `totalRaisedNetUsdc`).
    function vestedAmount(uint256 nodeId) public view returns (uint256) {
        NodeInfo storage node = _nodes[nodeId];
        if (node.totalRaisedNetUsdc == 0) return 0;

        uint256 progress = Math.min(1e18, Math.mulDiv(node.totalProtocolRevenue, 1e18, node.targetRevenueForFullVest));
        return Math.mulDiv(node.totalRaisedNetUsdc, progress, 1e18);
    }

    /// @notice Withdraws newly unlocked milestone-vested IPO proceeds to the node host.
    /// @param nodeId Target compute node identifier.
    function claimVestedProceeds(uint256 nodeId) external nonReentrant {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();
        if (msg.sender != node.host) revert Unauthorized();

        uint256 vested = vestedAmount(nodeId);
        uint256 claimable = vested > node.hostWithdrawnUsdc ? vested - node.hostWithdrawnUsdc : 0;
        if (claimable == 0) revert NothingToClaim();

        node.hostWithdrawnUsdc += claimable;
        emit VestedProceedsClaimed(nodeId, msg.sender, claimable);

        usdc.safeTransfer(msg.sender, claimable);
    }

    /// @inheritdoc INodeRegistryAndVault
    function getNodeExecutionInfo(uint256 nodeId)
        external
        view
        override
        returns (address host, address revenueToken, bool isActive)
    {
        NodeInfo storage node = _nodes[nodeId];
        return (node.host, node.revenueToken, node.isActive);
    }

    /// @notice Returns the `NodeInfo` struct for `nodeId`.
    /// @param nodeId Target compute node identifier.
    /// @return Full `NodeInfo` struct from storage.
    function nodes(uint256 nodeId) external view returns (NodeInfo memory) {
        return _nodes[nodeId];
    }

    /// @notice Returns the complete `NodeInfo` struct for a given `nodeId`.
    /// @param nodeId Target compute node identifier.
    /// @return Full `NodeInfo` struct from storage.
    function getNode(uint256 nodeId) external view returns (NodeInfo memory) {
        return _nodes[nodeId];
    }

    /// @inheritdoc INodeRegistryAndVault
    function recordSuccess(uint256 nodeId, uint256 grossRevenueUsdc) external override onlyAuthorizedSettlement {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();

        node.consecutiveFailures = 0;
        node.completedInferences += 1;
        node.totalProtocolRevenue += grossRevenueUsdc;

        emit NodeSuccessRecorded(nodeId, grossRevenueUsdc, node.totalProtocolRevenue, node.completedInferences);
    }

    /// @inheritdoc INodeRegistryAndVault
    function recordFailure(uint256 nodeId) external override onlyAuthorizedSettlement {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();

        if (node.consecutiveFailures < type(uint8).max) {
            node.consecutiveFailures += 1;
        }

        emit NodeFailureRecorded(nodeId, node.consecutiveFailures);
    }

    /// @notice Permissionlessly slashes 50% of a delinquent node's AVAX bond once `consecutiveFailures >= 3`,
    ///         routing 90% to shareholders (or 100% to treasury if `totalSupply() == 0`) and snapshotting unvested USDC.
    /// @param nodeId Delinquent compute node identifier.
    function slashNode(uint256 nodeId) external nonReentrant {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();
        if (node.isSlashed) revert NodeAlreadySlashed();
        if (node.consecutiveFailures < SLASH_THRESHOLD) revert SlashThresholdNotMet();

        uint256 slashedAvax = (node.avaxBond * SLASH_BPS) / BPS_DENOMINATOR;

        // Effects (CEI): update bond, flags, and unvested snapshot prior to external AVAX calls.
        node.avaxBond -= slashedAvax;
        node.isActive = false;
        node.isSlashed = true;
        node.remainingUnvestedUsdc = node.totalRaisedNetUsdc - vestedAmount(nodeId);

        uint256 shareholderPoolAvax = 0;
        uint256 treasuryAvax = slashedAvax;

        if (INodeRevenueToken(node.revenueToken).totalSupply() > 0) {
            shareholderPoolAvax = (slashedAvax * SLASH_SHAREHOLDER_BPS) / BPS_DENOMINATOR;
            treasuryAvax = slashedAvax - shareholderPoolAvax;
        }

        emit NodeSlashed(nodeId, msg.sender, slashedAvax, shareholderPoolAvax, treasuryAvax);

        if (shareholderPoolAvax > 0) {
            INodeRevenueToken(node.revenueToken).distributeSlashedAvax{value: shareholderPoolAvax}();
        }
        if (treasuryAvax > 0) {
            (bool ok,) = treasury.call{value: treasuryAvax}("");
            if (!ok) revert AvaxTransferFailed();
        }
    }

    /// @notice Burns any non-zero share balance on a slashed node to reclaim pro-rata unvested USDC
    ///         plus accrued USDC and slashed AVAX dividends from `NodeRevenueToken`.
    /// @param nodeId Slashed compute node identifier.
    /// @param shareAmount Amount of shares to burn (supports fractional secondary-market balances).
    function clawbackUnvested(uint256 nodeId, uint256 shareAmount) external nonReentrant {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();
        if (!node.isSlashed) revert NodeNotSlashed();
        if (shareAmount == 0) revert ZeroAmount();

        INodeRevenueToken token = INodeRevenueToken(node.revenueToken);
        uint256 supplyBefore = token.totalSupply();
        if (supplyBefore == 0 || IERC20(node.revenueToken).balanceOf(msg.sender) < shareAmount) {
            revert InsufficientShares();
        }

        uint256 unvestedReturned = Math.mulDiv(node.remainingUnvestedUsdc, shareAmount, supplyBefore);

        // Effects (CEI): deduct from remaining unvested pool and record clawback occurrence before payouts.
        node.remainingUnvestedUsdc -= unvestedReturned;
        node.hasClawbackOccurred = true;

        (uint256 dividendsUsdc, uint256 dividendsAvax) = token.burnForClawback(msg.sender, shareAmount);
        if (unvestedReturned > 0) {
            usdc.safeTransfer(msg.sender, unvestedReturned);
        }

        emit UnvestedClawedBack(nodeId, msg.sender, shareAmount, unvestedReturned, dividendsUsdc, dividendsAvax);
    }

    /// @notice Tops up a slashed node's AVAX bond to at least `minBond` and reactivates it.
    /// @dev Blocked if partial clawbacks occurred while shares still exist (`totalSupply() != 0`).
    ///      When `hasClawbackOccurred && totalSupply() == 0`, settles any unclaimed pre-slash vested USDC
    ///      to the host and performs a clean IPO/vesting state reset so the `nodeId` can raise fresh capital.
    /// @param nodeId Slashed compute node identifier.
    function topUpBondAndReactivate(uint256 nodeId) external payable nonReentrant {
        NodeInfo storage node = _nodes[nodeId];
        if (node.host == address(0)) revert NodeNotFound();
        if (msg.sender != node.host) revert Unauthorized();
        if (!node.isSlashed) revert NodeNotSlashed();

        node.avaxBond += msg.value;
        if (node.avaxBond < minBond) revert InsufficientBond();

        bool fullReset = false;
        uint256 unclaimedVested = 0;

        if (node.hasClawbackOccurred) {
            if (INodeRevenueToken(node.revenueToken).totalSupply() != 0) {
                revert PartialClawbackInProgress();
            }
            uint256 vested = vestedAmount(nodeId);
            if (vested > node.hostWithdrawnUsdc) {
                unclaimedVested = vested - node.hostWithdrawnUsdc;
            }

            node.sharesSold = 0;
            node.totalRaisedNetUsdc = 0;
            node.hostWithdrawnUsdc = 0;
            node.totalProtocolRevenue = 0;
            node.remainingUnvestedUsdc = 0;
            node.hasClawbackOccurred = false;
            fullReset = true;
        } else {
            node.remainingUnvestedUsdc = 0;
        }

        node.consecutiveFailures = 0;
        node.isSlashed = false;
        node.isActive = true;

        emit NodeReactivated(nodeId, node.host, node.avaxBond, fullReset);

        if (unclaimedVested > 0) {
            emit VestedProceedsClaimed(nodeId, node.host, unclaimedVested);
            usdc.safeTransfer(node.host, unclaimedVested);
        }
    }

    /// @dev Deploys a new `NodeRevenueToken` instance bound to this vault, the router, optional leaseManager, and USDC.
    function _deployRevenueToken(string calldata tokenName, string calldata tokenSymbol, uint256 nodeId)
        private
        returns (address)
    {
        NodeRevenueToken token = new NodeRevenueToken(tokenName, tokenSymbol, nodeId, address(this), router, address(usdc));
        if (leaseManager != address(0)) {
            token.setLeaseManager(leaseManager);
        }
        return address(token);
    }

    /// @dev Emits `NodeRegistered` in an isolated stack frame to avoid non-IR calldata stack depth limits.
    function _emitNodeRegistered(uint256 nodeId, address revenueToken, string calldata metadataURI) private {
        emit NodeRegistered(nodeId, msg.sender, revenueToken, msg.value, metadataURI);
    }
}
