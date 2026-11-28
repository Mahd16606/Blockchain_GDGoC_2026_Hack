// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title INodeRegistryAndVault
/// @notice Interface for the node registry and collateral vault used by Compute402Router.
interface INodeRegistryAndVault {
    /// @notice Returns execution metadata required to route compute payments to a node.
    /// @param nodeId Identifier of the compute node.
    /// @return host Address of the node operator/host.
    /// @return revenueToken Address of the node's revenue share token contract.
    /// @return isActive Whether the node is currently active and eligible to serve requests.
    function getNodeExecutionInfo(uint256 nodeId)
        external
        view
        returns (address host, address revenueToken, bool isActive);

    /// @notice Records a successful inference execution and gross USDC revenue for a node.
    /// @param nodeId Identifier of the compute node.
    /// @param grossRevenueUsdc Gross payment amount in USDC (6 decimals).
    function recordSuccess(uint256 nodeId, uint256 grossRevenueUsdc) external;

    /// @notice Records a failed inference execution for a node (may trigger slashing/deactivation).
    /// @param nodeId Identifier of the compute node.
    function recordFailure(uint256 nodeId) external;

    /// @notice Returns the configured hourly GPU lease rate in 6-decimal USDC for a node.
    /// @param nodeId Identifier of the compute node.
    /// @return Hourly lease rate in USDC (6 decimals).
    function getHourlyRate(uint256 nodeId) external view returns (uint256);
}
