// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title INodeRevenueToken
/// @notice Interface for per-node revenue share tokens used by Compute402Router and NodeRegistryAndVault.
interface INodeRevenueToken {
    /// @notice Mints revenue share tokens to an investor or host.
    /// @param to Recipient address.
    /// @param amount Amount of revenue tokens to mint.
    function mint(address to, uint256 amount) external;

    /// @notice Burns revenue share tokens during a clawback and settles accrued dividends.
    /// @param holder Token holder whose tokens are being burned.
    /// @param amount Amount of revenue tokens to burn.
    /// @return usdcPaid Amount of accrued USDC dividends paid out on burn.
    /// @return avaxPaid Amount of accrued slashed AVAX paid out on burn.
    function burnForClawback(address holder, uint256 amount) external returns (uint256 usdcPaid, uint256 avaxPaid);

    /// @notice Distributes USDC revenue proportionally to revenue token holders.
    /// @param amount Amount of USDC (6 decimals) to distribute.
    function distributeUsdcRevenue(uint256 amount) external;

    /// @notice Distributes slashed AVAX collateral proportionally to revenue token holders.
    function distributeSlashedAvax() external payable;

    /// @notice Claims all pending USDC and AVAX dividends for the caller.
    /// @return usdcAmount Amount of USDC claimed.
    /// @return avaxAmount Amount of AVAX claimed.
    function claimDividends() external returns (uint256 usdcAmount, uint256 avaxAmount);

    /// @notice Views pending claimable USDC and AVAX dividends for a user.
    /// @param user Address to query.
    /// @return pendingUsdc Claimable USDC amount.
    /// @return pendingAvax Claimable AVAX amount.
    function pendingDividends(address user) external view returns (uint256 pendingUsdc, uint256 pendingAvax);

    /// @notice Returns the total supply of revenue share tokens.
    /// @return Total token supply.
    function totalSupply() external view returns (uint256);

    /// @notice One-time binds the `ComputeLeaseManager` contract authorized to distribute USDC lease revenue.
    /// @param leaseManager_ Address of the deployed `ComputeLeaseManager`.
    function setLeaseManager(address leaseManager_) external;
}
