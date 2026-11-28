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
USDC="0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6"
REGISTRY="0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9"
ROUTER="0xF5b978164b719d8CffDaEbE480359A08b3E0d83B"
NODE1_TOKEN="0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373"
NODE2_TOKEN="0x8c8d54b14E1D454a2260DD68ce29230fDb948C33"
TREASURY="0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09"

MIN_BOND="200000000000000000" # 0.2 AVAX
ESCROW_TTL="8"                # 8 seconds

echo "=== Verifying Compute402 Contracts on Avalanche Fuji (${CHAIN_ID}) ==="

echo "[1/5] Verifying MockUSDC (${USDC})..."
forge verify-contract "${USDC}" \
  src/mocks/MockUSDC.sol:MockUSDC \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --watch

echo "[2/5] Verifying NodeRegistryAndVault (${REGISTRY})..."
REGISTRY_ARGS="$(cast abi-encode "constructor(address,address,uint256)" "${USDC}" "${TREASURY}" "${MIN_BOND}")"
forge verify-contract "${REGISTRY}" \
  src/NodeRegistryAndVault.sol:NodeRegistryAndVault \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${REGISTRY_ARGS}" \
  --watch

echo "[3/5] Verifying Compute402Router (${ROUTER})..."
ROUTER_ARGS="$(cast abi-encode "constructor(address,address,address,uint64)" "${USDC}" "${REGISTRY}" "${TREASURY}" "${ESCROW_TTL}")"
forge verify-contract "${ROUTER}" \
  src/Compute402Router.sol:Compute402Router \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${ROUTER_ARGS}" \
  --watch

echo "[4/5] Verifying Node 1 RevenueToken G4060 (${NODE1_TOKEN})..."
NODE1_ARGS="$(cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 GIKI-4060" "G4060" 1 "${REGISTRY}" "${ROUTER}" "${USDC}")"
forge verify-contract "${NODE1_TOKEN}" \
  src/NodeRevenueToken.sol:NodeRevenueToken \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${NODE1_ARGS}" \
  --watch

echo "[5/5] Verifying Node 2 RevenueToken ISB4090 (${NODE2_TOKEN})..."
NODE2_ARGS="$(cast abi-encode "constructor(string,string,uint256,address,address,address)" "Compute402 ISB-4090" "ISB4090" 2 "${REGISTRY}" "${ROUTER}" "${USDC}")"
forge verify-contract "${NODE2_TOKEN}" \
  src/NodeRevenueToken.sol:NodeRevenueToken \
  --chain-id "${CHAIN_ID}" \
  --verifier "${VERIFIER}" \
  --verifier-url "${VERIFIER_URL}" \
  --etherscan-api-key "${API_KEY}" \
  --constructor-args "${NODE2_ARGS}" \
  --watch

echo "=== All 5 Compute402 Contracts Submitted for Snowtrace/Routescan Verification ==="
