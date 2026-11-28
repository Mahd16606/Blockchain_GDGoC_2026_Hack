# Compute402

**Dual-Yield RWA GPU Cloud on Avalanche — Hourly Dedicated GPU Leasing (Primary Model) + HTTP x402 Pay-Per-Prompt Inference.**

> **Avalanche Team1 Basecamp Pakistan (`Blockchain_GDGoC_2026_Hack`)**  
> **Target Tracks:** **Track 04: AI & Blockchain** · **Track 02: Tooling** (`@compute402/sdk`) · **Track 01: Stocks** (`NodeRevenueToken` Dual-Yield GPU Micro-Equities)

---

## The Problem

1. **Emerging-Market Compute & AI Lockout:** 2.37M+ Pakistani freelancers and 30,000+ annual CS graduates face steep foreign-card cloud walls (`$20/mo` AI subscriptions & `$1–$3/hr` hyperscaler GPUs) while campus hostel and cybercafe RTX 4060/4090 rigs sit idle overnight.
2. **Broken DePIN Trust & Load-Shedding Risk:** Renting an untrusted consumer GPU upfront risks lost USDC during mid-training power cuts (load-shedding); settling after work exposes hosts to non-payment; and retail hardware investors have zero protection against operator rug-pulls.

## Dual-Yield RWA Architecture (4 On-Chain Protection Layers)

Compute402 pairs **Hourly Dedicated Sandboxed GPU Leasing** (`ComputeLeaseManager`) as the **primary revenue rail** with **HTTP x402 Pay-Per-Prompt Inference** (`Compute402Router`) filling idle GPU gaps. Both revenue streams flow into the **exact same `NodeRevenueToken` O(1) shareholder dividend pool**, the **exact same milestone-vesting vault**, and the **exact same 3-strike AVAX bond slashing engine**:

1. **Layer 1A — Primary Rail: Hourly Dedicated GPU Leasing (`ComputeLeaseManager`):** Renters escrow USDC (`$0.25/hr` RTX 4060 · `$0.40/hr` RTX 4090) for isolated Docker/JupyterLab/SSH containers (PyTorch LoRA fine-tuning, Whisper batch, CUDA notebooks). Each leased hour splits into **4 settlement checkpoints** (`15m` mainnet / `10s` Fuji live demo). Every verified telemetry epoch atomically splits **70% Host / 25% GPU Shareholders / 5% Protocol Treasury** (or `95/0/5` if zero shares minted) and unlocks **+25% IPO milestone vesting**. If load-shedding cuts power mid-training, `terminateAndRefund(leaseId)` permissionlessly returns **100% of unspent epochs** to the renter and records a failure strike. Renters finishing early can invoke `cancelEarly(leaseId)` to reclaim unused epochs with zero host penalty.
2. **Layer 1B — Secondary Rail: HTTP x402 Pay-Per-Prompt (`Compute402Router`):** Every `$0.002 USDC` AI prompt locks funds on-chain (via ERC-20 or gasless Circle **EIP-3009 `receiveWithAuthorization`**), settles on client-signed **EIP-712 `DeliveryAck`**, and splits **70/25/5** into the exact same dividend & vesting vault. Stalled prompts auto-refund 100% via `refundExpired(requestId)` after the `8s` TTL.
3. **Layer 2 — Slashable AVAX Collateral Bond & Milestone Vesting (`NodeRegistryAndVault` + `NodeRevenueToken`):** Every GPU host stakes a native AVAX bond (`0.1–0.2 AVAX` Fuji demo; `1.0+ AVAX` Mainnet). Three consecutive missed lease heartbeats or x402 timeouts unlock permissionless `slashNode(nodeId)`, slashing **50% of the AVAX bond** (**90% to GPU Shareholders** + **10% to Protocol Treasury**). Raised IPO capital (`98%` net after `2%` IPO fee) vests linearly with verified on-chain protocol revenue; slashed nodes allow instant `clawbackUnvested` to burn shares and recover **100% of unvested USDC**.
4. **Layer 3 — Zero-Downtime Sandboxed Provisioner & SDK (`@compute402/sdk` + `@compute402/nodes`):** Drop-in TypeScript SDK (`startGpuLease`, `terminateLease`, `stopLeaseEarly`, `infer`) and Express HTTP 402 middleware provision isolated container credentials, stream live CUDA/PyTorch telemetry via SSE, settle epochs on Fuji, and auto-failover x402 prompts to healthy backup GPUs in `<1.5s`.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client["User / Renter / AI Agent (@compute402/web & @compute402/sdk)"]
        UI["Next.js Mission Control (/app — GPU Lease Tab 1)"]
        SDK["Compute402Client (Lease + x402 Failover)"]
    end

    subgraph Gateway["Sandboxed GPU Provisioner & x402 Gateway (@compute402/nodes)"]
        LeaseEng["Docker / Jupyter / SSH Lease Engine (10s Epoch Runner)"]
        MW["Express x402 Middleware"]
        NodeA["Node 1: GIKI-RTX4060-Hostel11 ($0.25/hr · Kill-Switch)"]
        NodeB["Node 2: Islamabad-RTX4090-Backup ($0.40/hr)"]
    end

    subgraph Avalanche["Avalanche Fuji (43113) / C-Chain"]
        USDC["MockUSDC / Circle USDC (EIP-3009 v2)"]
        LeaseMgr["ComputeLeaseManager (Primary: Hourly Escrow + 4 Epochs/hr)"]
        Router["Compute402Router (Secondary: x402 Auth-Capture Escrow)"]
        Vault["NodeRegistryAndVault (AVAX Bonds + Vesting + 3-Strike Slashing)"]
        TokenA["NodeRevenueToken (G4060 · O(1) Dual-Yield USDC + AVAX)"]
        TokenB["NodeRevenueToken (ISB4090 · O(1) Dual-Yield USDC + AVAX)"]
        Treasury["Protocol Treasury (5% Clearing · 2% IPO · 10% Slash)"]
    end

    UI --> SDK
    SDK -- "1a. createLease ($0.25-$0.40/hr USDC)" --> LeaseMgr
    LeaseMgr <--> USDC
    SDK -- "1b. POST /leases/start" --> LeaseEng
    LeaseEng --> NodeA
    LeaseEng -- "Every 10s: settleEpoch(telemetryHash) 70/25/5" --> LeaseMgr
    SDK -. "Power Cut -> terminateAndRefund (100% Unspent)" .-> LeaseMgr

    SDK -- "2a. x402 Prompt ($0.002 USDC)" --> MW
    SDK -- "2b. lockEscrow / EIP-3009" --> Router
    Router <--> USDC
    MW -. "Load-Shedding Failover (<1.5s)" .-> NodeB
    MW -- "capturePayment (70/25/5)" --> Router

    LeaseMgr -- "recordSuccess / recordFailure" --> Vault
    Router -- "recordSuccess / recordFailure" --> Vault
    LeaseMgr -- "25% Lease Yield" --> TokenA
    Router -- "25% Prompt Yield" --> TokenA
    LeaseMgr -- "25% Lease Yield" --> TokenB
    Router -- "25% Prompt Yield" --> TokenB
    LeaseMgr -- "5% Fee" --> Treasury
    Router -- "5% Fee" --> Treasury
    Vault -- "3/3 Strikes -> 50% AVAX Slash (90% Holders / 10% Treasury)" --> TokenA
```

---

## Verified Avalanche Fuji (`43113`) Deployment Manifest

Single source of truth: [`packages/web3/deployments.fuji.json`](./packages/web3/deployments.fuji.json)

| Contract | Address | Status | Snowtrace Explorer |
| :--- | :--- | :--- | :--- |
| **`ComputeLeaseManager`** *(Primary)* | `0x6B30Fa29D34E7BbD9cC2FbFFa96c2eC0a5bFF149` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x6B30Fa29D34E7BbD9cC2FbFFa96c2eC0a5bFF149) |
| **`Compute402Router`** *(x402 Secondary)* | `0x405C796ba5755f6D05A886f37370e8c7F9caFf69` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x405C796ba5755f6D05A886f37370e8c7F9caFf69) |
| **`NodeRegistryAndVault`** | `0xB15D998e454dA5c67613a725D7cfEd0359d46F85` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0xB15D998e454dA5c67613a725D7cfEd0359d46F85) |
| **`NodeRevenueToken` (Node 1 · `G4060`)** | `0x9484361b25e1387fB35E2411D43Ea279c117dE99` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x9484361b25e1387fB35E2411D43Ea279c117dE99) |
| **`NodeRevenueToken` (Node 2 · `ISB4090`)** | `0x2f0c605F528Cd60624F83Ab2F3750C13D637ab2e` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x2f0c605F528Cd60624F83Ab2F3750C13D637ab2e) |
| **`MockUSDC` (`"USD Coin"` v2, 6 dec)** | `0x9e3BB256EC6Fb860C6c30CEE58c38f6850eE95Eb` | Verified | [View on Snowtrace](https://testnet.snowtrace.io/address/0x9e3BB256EC6Fb860C6c30CEE58c38f6850eE95Eb) |

> **Why `MockUSDC` on Fuji?** Circle's Fuji faucet strictly rate-limits drip amounts, which would bottleneck back-to-back live judge rounds. `MockUSDC` implements Circle FiatTokenV2's exact 6-decimal ERC-20 + EIP-3009 (`EIP712("USD Coin", "2")`, `receiveWithAuthorization`) interface. Promoting to **Avalanche C-Chain Mainnet (`43114`)** requires changing **1 constructor argument** (`usdc_ = 0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E`) with **zero Solidity modifications**.

---

## Testnet Demo Scale vs. Mainnet Production

Parameters on Fuji are intentionally time-compressed so judges can watch a full hourly GPU lease checkpoint cycle, mid-training load-shedding refund, x402 failover, bond slash, and 100% milestone vesting unlock live on stage in under 3 minutes:

| Parameter | Fuji Testnet Live Demo (`43113`) | Avalanche C-Chain Mainnet (`43114`) |
| :--- | :--- | :--- |
| **Lease Checkpoint (`epochDuration`)** | **10 seconds** (`40s` = 1 full demo hour) | **15 minutes (`900s`)** (`4 × 15m` = 1 hour) |
| **Heartbeat Grace (`heartbeatGrace`)** | **6 seconds** (`16s` total power-cut refund window) | **3 minutes (`180s`)** |
| **Hourly GPU Lease Rates** | **Node 1: `$0.25/hr`** (`$0.0625/ep`) · **Node 2: `$0.40/hr`** (`$0.10/ep`) | **$0.25 – $1.50/hr** (host-configured) |
| **100% Milestone Vesting Target** | **1 leased hour (`4` epochs = `+25%` vest/epoch)** | **$500 – $2,500 USDC** verified revenue |
| **x402 Prompt Price & Escrow TTL** | **$0.002 USDC** · **8 seconds** TTL | **$0.001 – $0.01 USDC** · **30 seconds** TTL |
| **Minimum Host Bond (`minBond`)** | **0.1 – 0.2 AVAX** | **1.0 – 10.0+ AVAX** |
| **GPU Share Price** | **$0.10 USDC** / whole share | **$5.00 USDC** / whole share |
| **Dual-Yield Revenue Split** | **70% Host / 25% Shareholders / 5% Treasury** | **70% Host / 25% Shareholders / 5% Treasury** |
| **IPO & Slashing Economics** | **2% IPO fee · 3 strikes -> 50% slash (90/10)** | **2% IPO fee · 3 strikes -> 50% slash (90/10)** |

---

## Security & Testing Summary

- **71 Passing Foundry Tests across 7 Suites** (`MockUSDC.t.sol`, `NodeRevenueToken.t.sol`, `NodeRegistryAndVault.t.sol`, `Compute402Router.t.sol`, `ComputeLeaseManager.t.sol`, `Compute402Integration.t.sol`, `DeployAndScripts.t.sol`), including 256-run fuzz tests proving exact zero-dust USDC conservation across hourly lease epoch settlements, power-cut refunds, voluntary early stops, and `O(1)` dual-asset dividend claims.
- **Modular Bytecode Discipline:** All contracts sit well below the `24,576 B` EVM limit (`ComputeLeaseManager`: `7,759 B`, `Compute402Router`: `6,950 B`, `NodeRevenueToken`: `6,858 B`, `NodeRegistryAndVault`: `18,851 B`).
- **Strict Solvency & Dust Conservation:** `ACC_PRECISION = 1e30` with per-account sub-wei remainder tracking guarantees `contractBalance >= sum(pendingDividends)` and `<= 1 wei` rounding dust per holder.
- **Reentrancy & CEI Hardening:** OpenZeppelin `ReentrancyGuard`, `SafeERC20`, and strict Checks-Effects-Interactions transitions across `ComputeLeaseManager`, `Compute402Router`, `NodeRegistryAndVault`, and `NodeRevenueToken`.

---

## 4-Act Live Stage Demo Guide

1. **Act 1 — Hourly Dedicated GPU Leasing & Live Milestone Vesting (`GPU Lease` Tab 1):** Select `GIKI-RTX4060-Hostel11 ($0.25/hr)` with `PyTorch LoRA Fine-Tune` (`1 Demo Hour = 4 epochs`), click **Launch Sandboxed GPU Lease** (`$0.25 USDC` escrowed on Fuji), inspect the isolated container credentials (`Jupyter Token` + `SSH`) and live CUDA telemetry stream, and watch **Epoch 1 settle on Fuji in 10s** — visibly bumping **Shareholder Dividends**, **Protocol Treasury**, and **+25% IPO Milestone Vesting** on `GPU Market`.
2. **Act 2 — Mid-Training Load-Shedding Kill-Switch & 100% Unspent Refund (`GPU Lease`):** Flip **Simulate Load-Shedding (Kill Node A)** ON mid-training. Watch container heartbeats drop (`POWER_LOSS_DETECTED`), wait out the `16s` grace countdown, and click **Claim Power-Cut Refund** — executing `ComputeLeaseManager.terminateAndRefund` on Snowtrace to return **100% of the 3 unused epochs (`$0.1875 USDC`)** to the renter while recording Strike `1/3` on Node A.
3. **Act 3 — Dual-Yield Secondary Rail: x402 Auto-Failover (`AI Chat (x402)` Tab 2):** Switch to `AI Chat (x402)` and send a `$0.002` prompt while Node A is killed. Watch `@compute402/sdk` lock escrow on Node A, auto-failover to `Islamabad-RTX4090-Backup` in `<1.5s`, settle on Fuji, and auto-refund Node A's expired `8s` escrow.
4. **Act 4 — 3/3 Strikes, 50% AVAX Bond Slash & Unvested Clawback (`GPU Market` Tab 3 -> `Host & SDK` Tab 4):** Reach `3/3` failures on Node A, trigger permissionless **`slashNode`** (50% AVAX bond routed 90% to shareholders / 10% to treasury), execute **`clawbackUnvested`** to recover unvested IPO USDC, and register a new Dual-Yield GPU node (`$/hr` + `$/prompt`) in `Host & SDK`.

---

## Quickstart Commands

### 1. Run Smart Contract Tests & Fuji Demo Reset
```bash
cd contracts
forge build --sizes
forge test -vvv

# Reset Fuji Node 1 & Node 2 state between live judge rounds:
forge script script/ResetDemo.s.sol:ResetDemo --rpc-url fuji --broadcast

# Re-verify all 6 contracts on Routescan / Snowtrace Fuji:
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
# Copy apps/nodes/.env.example -> apps/nodes/.env (set DEMO_SIMULATION_MODE=false + OPERATOR_PRIVATE_KEY for live on-chain mode)
corepack pnpm dev:nodes

# Terminal 2 — Start Next.js Web App (Port 3000)
# Copy apps/web/.env.example -> apps/web/.env.local (set NEXT_PUBLIC_USE_MOCK=true for zero-RPC simulator, or false + DEMO_AGENT_PRIVATE_KEY for Live Fuji)
corepack pnpm dev:web
```

### 4. Run Live Fuji Dual-Yield Smoke Test (x402 Router + Hourly LeaseManager)
```bash
cd packages/web3
npx tsx scripts/smoke-test-fuji.ts --live
```
