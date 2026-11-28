# Compute402

**Pay-per-prompt AI inference & fractional GPU micro-equities on Avalanche.**

> **Avalanche Team1 Basecamp Pakistan (`Blockchain_GDGoC_2026_Hack`)**  
> **Target Tracks:** **Track 04: AI & Blockchain** · **Track 02: Tooling** (`@compute402/sdk`) · **Track 01: Stocks** (`NodeRevenueToken` GPU Micro-Equities)

---

## The Problem

1. **Emerging-Market AI Lockout:** 2.37M+ Pakistani freelancers and 30,000+ annual CS graduates face `$20/month` foreign card walls and FX friction just to run AI models, while campus lab and cybercafe RTX GPUs sit idle overnight.
2. **Broken DePIN Trust:** Paying untrusted GPU hosts upfront risks stolen funds during power drops (load-shedding); paying after inference exposes hosts to non-payment; and retail hardware investors have zero protection against operator rug-pulls.

## 4-Layer On-Chain Protection Architecture

Compute402 turns HTTP `402 Payment Required` into an atomic, sub-second clearinghouse on Avalanche:

1. **Layer 1 — x402 Auth-Capture Escrow (`Compute402Router`):** Every `$0.002 USDC` prompt locks funds on-chain (via standard ERC-20 or gasless Circle **EIP-3009 `receiveWithAuthorization`**). Funds release **70% to the GPU Host, 25% to GPU Shareholders, and 5% to the Protocol Treasury** only when the client signs an **EIP-712 `DeliveryAck(bytes32 requestId, bytes32 responseHash, uint256 nodeId)`**. If a node stalls past the escrow TTL, `refundExpired(requestId)` returns **100% of the USDC** to the user.
2. **Layer 2 — Slashable AVAX Collateral Bond (`NodeRegistryAndVault`):** Every GPU host stakes a native AVAX bond (`0.2 AVAX` on Fuji demo; `1.0+ AVAX` on Mainnet). Three consecutive timeout refunds unlock permissionless `slashNode(nodeId)`, slashing **50% of the AVAX bond** (**90% to GPU Shareholders** as instant AVAX indemnity + **10% to the Protocol Treasury**) and deactivating the delinquent node.
3. **Layer 3 — O(1) Dual-Asset Micro-Equities & Milestone Vesting (`NodeRevenueToken`):** Anyone can co-own fractional ERC-20 GPU shares (`G4060`, `ISB4090`) that stream both **USDC inference yield** and **slashed AVAX indemnities** in `O(1)` gas via a `1e30`-scaled accumulator. Raised IPO capital (`98%` net after a `2%` protocol IPO fee) is locked in the vault and vests **strictly linearly with verified on-chain inference revenue**. If a host is slashed early, shareholders burn shares via `clawbackUnvested` to recover **100% of unvested USDC**.
4. **Layer 4 — Zero-Downtime SDK Auto-Failover (`@compute402/sdk`):** Drop-in TypeScript client & Express HTTP 402 middleware detect node power cuts (`HTTP 502/503/504` or `>2.5s` timeout), seamlessly re-route the prompt to a healthy backup GPU in `<1.5s`, and schedule automatic `refundExpired` recovery on the failed node's escrow.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["User / AI Agent (@compute402/web & @compute402/sdk)"]
        UI["Next.js Mission Control (/app)"]
        SDK["Compute402Client (Auto-Failover + EIP-712 Signer)"]
    end

    subgraph Gateway["GPU Node Gateway (@compute402/nodes)"]
        MW["Express x402 Middleware"]
        NodeA["Node 1: GIKI-RTX4060-Hostel11 (Kill-Switch Ready)"]
        NodeB["Node 2: Islamabad-RTX4090-Backup"]
    end

    subgraph Avalanche["Avalanche Fuji (43113) / C-Chain"]
        USDC["MockUSDC / Circle USDC (EIP-3009 v2)"]
        Router["Compute402Router (Auth-Capture Escrow)"]
        Vault["NodeRegistryAndVault (AVAX Bonds + Vesting + Slashing)"]
        TokenA["NodeRevenueToken (G4060 · O(1) USDC + AVAX Dividends)"]
        TokenB["NodeRevenueToken (ISB4090 · O(1) USDC + AVAX Dividends)"]
        Treasury["Protocol Treasury (5% Clearing · 2% IPO · 10% Slash)"]
    end

    UI --> SDK
    SDK -- "1. POST /infer -> HTTP 402 Quote" --> MW
    SDK -- "2. lockEscrow / EIP-3009 Auth ($0.002 USDC)" --> Router
    Router <--> USDC
    MW -- "3. Verify On-Chain Escrow" --> Router
    MW --> NodeA
    MW -. "Load-Shedding Failover (<1.5s)" .-> NodeB
    SDK -- "4. Sign 3-Field EIP-712 DeliveryAck" --> MW
    MW -- "5. capturePayment (70/25/5 Split)" --> Router
    SDK -. "8s TTL Expired -> refundExpired (100% Refund)" .-> Router
    Router -- "recordSuccess / recordFailure" --> Vault
    Router -- "25% USDC Yield" --> TokenA
    Router -- "25% USDC Yield" --> TokenB
    Router -- "5% Fee" --> Treasury
    Vault -- "3/3 Fails -> 50% Bond Slash (90% Holders / 10% Treasury)" --> TokenA
    Vault -- "2% IPO + 10% Slash Fee" --> Treasury
```

---

## Verified Avalanche Fuji (`43113`) Deployment Manifest

Single source of truth: [`packages/web3/deployments.fuji.json`](./packages/web3/deployments.fuji.json)

| Contract | Address | Status | Snowtrace Explorer |
| :--- | :--- | :--- | :--- |
| **`Compute402Router`** | `0xF5b978164b719d8CffDaEbE480359A08b3E0d83B` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0xF5b978164b719d8CffDaEbE480359A08b3E0d83B) |
| **`NodeRegistryAndVault`** | `0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9) |
| **`NodeRevenueToken` (Node 1 · `G4060`)** | `0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373) |
| **`NodeRevenueToken` (Node 2 · `ISB4090`)** | `0x8c8d54b14E1D454a2260DD68ce29230fDb948C33` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x8c8d54b14E1D454a2260DD68ce29230fDb948C33) |
| **`MockUSDC` (`"USD Coin"` v2, 6 dec)** | `0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6) |

> **Why `MockUSDC` on Fuji?** Circle's Fuji faucet strictly rate-limits drip amounts, which would bottleneck back-to-back live judge rounds. `MockUSDC` implements Circle FiatTokenV2's exact 6-decimal ERC-20 + EIP-3009 (`EIP712("USD Coin", "2")`, `receiveWithAuthorization`) interface. Promoting to **Avalanche C-Chain Mainnet (`43114`)** requires changing **1 constructor argument** (`usdc_ = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E`) with **zero Solidity modifications**.

---

## Testnet Demo Scale vs. Mainnet Production

Parameters on Fuji are intentionally scaled so judges can watch a full escrow expiry, bond slash, and 100% milestone vesting cycle live on stage in under 90 seconds:

| Parameter | Fuji Testnet Demo (`43113`) | Avalanche C-Chain Mainnet (`43114`) |
| :--- | :--- | :--- |
| **Escrow Timeout (`escrowTTL`)** | **8 seconds** (instant live refund demo) | **30 seconds** (configurable `5s–300s`) |
| **Minimum Host Bond (`minBond`)** | **0.2 AVAX** | **1.0 – 10.0+ AVAX** |
| **GPU Share Price** | **$0.10 USDC** / whole share | **$5.00 USDC** / whole share |
| **100% Milestone Vesting Target** | **$0.008 USDC** (4 prompts = 100% vested) | **$500 – $2,500 USDC** verified revenue |
| **Price per AI Prompt** | **$0.002 USDC** (`2,000` atomic units) | **$0.001 – $0.01 USDC** (market-priced) |
| **Capture Revenue Split** | **70% Host / 25% Shareholders / 5% Treasury** | **70% Host / 25% Shareholders / 5% Treasury** |
| **IPO & Slashing Economics** | **2% IPO fee · 3 fails -> 50% slash (90/10)** | **2% IPO fee · 3 fails -> 50% slash (90/10)** |

---

## Monetization, Non-Crypto Onboarding & $10k Mainnet Rollout

### Protocol Treasury Fee Streams
- **5% Inference Clearing Fee** on every settled x402 prompt (`Compute402Router.capturePayment`).
- **2% GPU Micro-Equity IPO Fee** on primary share issuance (`NodeRegistryAndVault.buyShares`).
- **10% Slashed Bond Penalty** on every delinquent host slash (`NodeRegistryAndVault.slashNode`).

### Frictionless Consumer Onboarding Funnel
1. **Today (Fuji Judging):** **1-Click Demo Session Wallet** — server-relayed Fuji signer lets judges test live transactions immediately with zero seed phrases or browser popups (plus full MetaMask / Core Wallet support).
2. **Gasless USDC Layer:** **EIP-3009 `receiveWithAuthorization` + EIP-712 `DeliveryAck`** — users pay pure USDC per prompt without needing native AVAX for gas.
3. **Mainnet Consumer Ramp:** **Embedded Google Social Smart Wallet** paired with a **PVARA-licensed PKR on/off-ramp** so students and freelancers top up in PKR in seconds.

### $10,000 60-Day C-Chain Mainnet Rollout

| Phase | Allocation | Deliverable & Measurable On-Chain KPI |
| :--- | :--- | :--- |
| **Days 1–15: Audit & C-Chain Launch** | **$3,000** | Smart contract audit, C-Chain deployment (native Circle USDC), and embedded Google Smart Wallet + EIP-3009 gasless relay. |
| **Days 16–40: Campus User Acquisition** | **$4,000** | `$1 USDC` inference credits for **4,000+ CS students & freelancers** across **GIKI, NUST, FAST & LUMS** (= **2,000,000+ C-Chain prompts**). |
| **Days 41–60: GPU Supply Bootstrap** | **$3,000** | `$30` host onboarding & uptime bounties for **100 campus & cybercafe RTX nodes** locking **100+ AVAX** in collateral bonds. |

---

## Security & Testing Summary

- **58 Passing Foundry Tests across 6 Suites** (`MockUSDC.t.sol`, `NodeRevenueToken.t.sol`, `NodeRegistryAndVault.t.sol`, `Compute402Router.t.sol`, `Compute402Integration.t.sol`, `DeployAndScripts.t.sol`), including fuzz tests on `O(1)` dividend conservation across randomized transfers, mints, burns, and claims.
- **Strict Solvency & Dust Conservation:** `ACC_PRECISION = 1e30` with per-account sub-wei remainder tracking guarantees `contractBalance >= sum(pendingDividends)` and `<= 1 wei` rounding dust per holder.
- **Replay & Front-Run Immunity:** EIP-712 `DeliveryAck` binds `(requestId, responseHash, nodeId, chainId, verifyingContract)`; EIP-3009 `lockEscrowWithAuthorization` enforces `to == address(Compute402Router)` inside USDC so mempool observers cannot hijack authorizations.
- **Reentrancy & CEI Hardening:** OpenZeppelin `ReentrancyGuard`, `SafeERC20`, and strict Checks-Effects-Interactions state transitions (`None -> Locked -> Captured | Refunded`) across every external call and native AVAX transfer.

---

## 4-Act Live Stage Demo Guide

1. **Act 1 — Pay-Per-Prompt AI & Live O(1) Dividends (`Playground` -> `GPU Market`):** Run a `$0.002 USDC` prompt. Inspect the 4-step x402 receipt (`402 Quote -> 8s Escrow Lock -> EIP-712 DeliveryAck -> 70/25/5 Fuji Settlement`) with clickable Snowtrace links, and watch your shareholder USDC dividend & Protocol Treasury tickers increment live.
2. **Act 2 — Load-Shedding Kill-Switch, Auto-Failover & 8s Refund (`Playground`):** Toggle **Simulate Power Cut** on `GIKI-RTX4060-Hostel11` and send a prompt. `@compute402/sdk` locks escrow on Node 1, detects the outage, fails over to `Islamabad-RTX4090-Backup` in `<1.5s`, and automatically executes `refundExpired` on Node 1's escrow when the 8s countdown hits `0.0s`.
3. **Act 3 — 3/3 Failures, 50% AVAX Bond Slash & Unvested Clawback (`GPU Market`):** Trigger two additional timeouts (`3/3` Slash Guard) to unlock **Slash Bond** (`50%` AVAX bond slashed -> `90%` to shareholders, `10%` to treasury), then click **Clawback Unvested Capital** to burn shares and recover unvested IPO USDC.
4. **Act 4 — GPU Host Onboarding & `@compute402/sdk` Quickstart (`Host a GPU`):** Register a new bonded RTX node on Fuji and inspect the 10-line `@compute402/sdk` integration snippet.

---

## Quickstart Commands

### 1. Run Smart Contract Tests & Fuji Demo Reset
```bash
cd contracts
forge test -vvv

# Reset Fuji Node 1 & Node 2 state between live judge rounds:
forge script script/ResetDemo.s.sol:ResetDemo --rpc-url fuji --broadcast

# Re-verify all 5 contracts on Routescan / Snowtrace Fuji:
./script/verify-fuji.sh        # macOS / Linux / Git Bash
pwsh ./script/verify-fuji.ps1  # Windows PowerShell
```

### 2. Install & Build Monorepo
```bash
corepack pnpm install
corepack pnpm -r typecheck
corepack pnpm -r build
```

### 3. Start GPU Node Gateway + Web Mission Control
```bash
# Terminal 1 — Start GPU Node Express Gateway (Port 4000)
# Copy apps/nodes/.env.example -> apps/nodes/.env (set DEMO_SIMULATION_MODE=false + AGENT_PRIVATE_KEY for live on-chain mode)
corepack pnpm dev:nodes

# Terminal 2 — Start Next.js Web App (Port 3000)
# Copy apps/web/.env.example -> apps/web/.env.local (set NEXT_PUBLIC_USE_MOCK=true for zero-RPC simulator, or false + DEMO_AGENT_PRIVATE_KEY for Live Fuji)
corepack pnpm dev:web
```

### 4. Run Live Fuji Pre-Flight Smoke Test
```bash
corepack pnpm --filter @compute402/web3 smoke-test
```
