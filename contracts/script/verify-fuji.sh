#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Compute402 — Avalanche Fuji (Chain ID: 43113) Contract Verification Script
# Verifier: Routescan / Snowtrace Testnet Etherscan-compatible API
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTRACTS_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${CONTRACTS_DIR}"

CHAIN_ID=43113
VERIFIER="etherscan"
VERIFIER_URL="https://api.routescan.io/v2/network/testnet/evm/43113/etherscan"
API_KEY="${SNOWTRACE_API_KEY:-verifyContract}"

# Authoritative Fuji Deployment Addresses (packages/web3/deployments.fuji.json)
USDC="0x9e3BB256EC6Fb860C6c30CEE58c38f6850eE95Eb"
REGISTRY="0xB15D998e454dA5c67613a725D7cfEd0359d46F85"
ROUTER="0x405C796ba5755f6D05A886f37370e8c7F9caFf69"
LEASE_MANAGER="0x6B30Fa29D34E7BbD9cC2FbFFa96c2eC0a5bFF149"
NODE1_TOKEN="0x9484361b25e1387fB35E2411D43Ea279c117dE99"
NODE2_TOKEN="0x2f0c605F528Cd60624F83Ab2F3750C13D637ab2e"
TREASURY="0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09"

MIN_BOND="200000000000000000" # Constructor arg: 0.2 AVAX
ESCROW_TTL="8"                # 8 seconds
EPOCH_DURATION="10"           # 10 seconds
HEARTBEAT_GRACE="6"           # 6 seconds

echo "=== Verifying All 6 Compute402 Contracts on Avalanche Fuji (${CHAIN_ID}) ==="

echo "[1/6] Verifying MockUSDC (${USDC})..."
forge verify-contract "${USDC}" \
  src/mocks/MockUSDC.sol:MockUSDC \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --watch

echo "[2/6] Verifying NodeRegistryAndVault (${REGISTRY})..."
REGISTRY_ARGS="$(cast abi-encode "constructor(address,address,uint256)" "${USDC}" "${TREASURY}" "${MIN_BOND}")"
forge verify-contract "${REGISTRY}" \
  src/NodeRegistryAndVault.sol:NodeRegistryAndVault \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${REGISTRY_ARGS}" \
  --watch

echo "[3/6] Verifying Compute402Router (${ROUTER})..."
ROUTER_ARGS="$(cast abi-encode "constructor(address,address,address,uint64)" "${USDC}" "${REGISTRY}" "${TREASURY}" "${ESCROW_TTL}")"
forge verify-contract "${ROUTER}" \
  src/Compute402Router.sol:Compute402Router \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${ROUTER_ARGS}" \
  --watch

echo "[4/6] Verifying ComputeLeaseManager (${LEASE_MANAGER})..."
LEASE_ARGS="$(cast abi-encode "constructor(address,address,address,uint256,uint256)" "${USDC}" "${REGISTRY}" "${TREASURY}" "${EPOCH_DURATION}" "${HEARTBEAT_GRACE}")"
forge verify-contract "${LEASE_MANAGER}" \
  src/ComputeLeaseManager.sol:ComputeLeaseManager \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${LEASE_ARGS}" \
  --watch

echo "[5/6] Verifying Node 1 RevenueToken G4060 (${NODE1_TOKEN})..."
NODE1_ARGS="$(cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 GIKI-4060" "G4060" 1 "${REGISTRY}" "${ROUTER}" "${USDC}")"
forge verify-contract "${NODE1_TOKEN}" \
  src/NodeRevenueToken.sol:NodeRevenueToken \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${NODE1_ARGS}" \
  --watch

echo "[6/6] Verifying Node 2 RevenueToken ISB4090 (${NODE2_TOKEN})..."
NODE2_ARGS="$(cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 ISB-4090" "ISB4090" 2 "${REGISTRY}" "${ROUTER}" "${USDC}")"
forge verify-contract "${NODE2_TOKEN}" \
  src/NodeRevenueToken.sol:NodeRevenueToken \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${NODE2_ARGS}" \
  --watch

echo "=== All 6 Compute402 Contracts Verified on Routescan / Snowtrace Fuji ==="
