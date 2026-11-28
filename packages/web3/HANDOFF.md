# Compute402 Web3 Team Handoff (`@compute402/web3`)

Production Web3 package connecting the deployed Avalanche Fuji smart contracts to:
- **Friend A** (`/packages/sdk`, `/apps/nodes`) — pure Node.js / `viem` v2, **zero React/wagmi imports**.
- **Friend B** (`/apps/web`) — Next.js App Router + `wagmi` v2 hooks + 1-click Demo Agent Wallet.

All workspace packages consume `@compute402/web3` via `"@compute402/web3": "workspace:*"` in the pnpm monorepo.

---

## 1. Live Avalanche Fuji Deployments (Chain ID `43113`)

Source of truth: [`packages/web3/deployments.fuji.json`](./deployments.fuji.json) (exported as `FUJI_DEPLOYMENTS`).

| Contract / Asset | Live Fuji Address | Snowtrace Link |
| --- | --- | --- |
| **Compute402Router** | `0xF5b978164b719d8CffDaEbE480359A08b3E0d83B` | [View Router](https://testnet.snowtrace.io/address/0xF5b978164b719d8CffDaEbE480359A08b3E0d83B) |
| **NodeRegistryAndVault** | `0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9` | [View Registry](https://testnet.snowtrace.io/address/0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9) |
| **Node A RevenueToken (`G4060`, Node ID `1`)** | `0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373` | [View G4060](https://testnet.snowtrace.io/address/0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373) |
| **Node B RevenueToken (`ISB4090`, Node ID `2`)** | `0x8c8d54b14E1D454a2260DD68ce29230fDb948C33` | [View ISB4090](https://testnet.snowtrace.io/address/0x8c8d54b14E1D454a2260DD68ce29230fDb948C33) |
| **Fuji USDC (`MockUSDC` EIP-3009, 6 dec)** | `0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6` | [View USDC](https://testnet.snowtrace.io/address/0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6) |
| **Protocol Treasury / Deployer** | `0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09` | [View Treasury](https://testnet.snowtrace.io/address/0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09) |

### Active Demo Parameters
- **Network / RPC:** Avalanche Fuji (`43113`), `https://api.avax-test.network/ext/bc/C/rpc`
- **Escrow Timeout (`escrowTTL`):** `8` seconds
- **Minimum Host Bond (`minBond`):** `0.2 AVAX` (`200000000000000000` wei)
- **Primary IPO Share Price:** `$0.10` USDC per whole share (`100_000` raw 6-decimal USDC per `1e18` shares; max `100` shares/node)
- **Milestone Vesting Target (`targetRevenueForFullVest`):** `$0.008` USDC (`8_000` raw) — every `$0.002` inference unlocks **25%** of the host's IPO proceeds
- **Inference Revenue Split:** **70% Host / 25% Shareholders / 5% Treasury** (or 95% Host / 5% Treasury if `totalSupply == 0`)
- **Slashing Threshold:** `3` consecutive expired refunds -> `slashNode(nodeId)` slashes **50%** of AVAX bond (**90%** to shareholders, **10%** to treasury) and opens `clawbackUnvested`

---

## 2. Handoff for Friend A (`/packages/sdk` & `/apps/nodes` — Node.js / Pure `viem`)

> **Import rule:** Import ONLY from `"@compute402/web3"` (100% React-free & wagmi-free). Never import `"@compute402/web3/hooks"` in Node.js packages.

### A. x402 Client SDK (Gasless Auth, DeliveryAck, 8s Timeout Refund + Failover Node `1n` -> Node `2n`)

```ts
import {
  FUJI_DEPLOYMENTS,
  createDemoAgentClient,
  generateRequestId,
  hashResponsePayload,
  type Hex,
} from "@compute402/web3";

const agent = createDemoAgentClient(process.env.DEMO_AGENT_PRIVATE_KEY as Hex);

export async function runProtectedInference(prompt: string) {
  const priceUsdc = 2_000n; // $0.002 USDC
  const primaryNodeId = FUJI_DEPLOYMENTS.nodeAId; // 1n
  const backupNodeId = FUJI_DEPLOYMENTS.nodeBId;  // 2n

  // 1. Try Primary Node A with gasless EIP-3009 authorization (0 gas for payer)
  const requestIdA = generateRequestId();
  const authA = await agent.signGaslessEscrowAuth(priceUsdc, 300);

  try {
    const resA = await fetch("http://localhost:4001/v1/infer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(8_500),
      body: JSON.stringify({
        requestId: requestIdA,
        nodeId: primaryNodeId.toString(),
        prompt,
        auth: {
          ...authA,
          value: authA.value.toString(),
          validAfter: authA.validAfter.toString(),
          validBefore: authA.validBefore.toString(),
        },
      }),
    });

    if (!resA.ok) throw new Error(`Node A failed with HTTP ${resA.status}`);
    const { responseText } = (await resA.json()) as { responseText: string };

    // 2. Sign EIP-712 DeliveryAck so Node A can capture payment on-chain
    const responseHash = hashResponsePayload(responseText);
    const clientAckSig = await agent.signDeliveryAck(requestIdA, responseHash, primaryNodeId);

    await fetch("http://localhost:4001/v1/ack", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId: requestIdA, responseHash, clientAckSig }),
    });

    return { nodeId: primaryNodeId, requestId: requestIdA, responseText };
  } catch {
    // 3. Node A timed out (> 8s TTL): refund expired escrow on-chain & record failure
    const refundTx = await agent.refundExpired(requestIdA);
    console.log("Refunded Node A escrow:", refundTx.snowtraceUrl);

    // 4. Seamless failover to Backup Node B (nodeId = 2n)
    const requestIdB = generateRequestId();
    const authB = await agent.signGaslessEscrowAuth(priceUsdc, 300);

    const resB = await fetch("http://localhost:4002/v1/infer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        requestId: requestIdB,
        nodeId: backupNodeId.toString(),
        prompt,
        auth: {
          ...authB,
          value: authB.value.toString(),
          validAfter: authB.validAfter.toString(),
          validBefore: authB.validBefore.toString(),
        },
      }),
    });

    const { responseText } = (await resB.json()) as { responseText: string };
    const responseHash = hashResponsePayload(responseText);
    const clientAckSig = await agent.signDeliveryAck(requestIdB, responseHash, backupNodeId);

    await fetch("http://localhost:4002/v1/ack", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId: requestIdB, responseHash, clientAckSig }),
    });

    return { nodeId: backupNodeId, requestId: requestIdB, responseText, refundTx };
  }
}
```

### B. GPU Host / Relayer (`/apps/nodes` — Pre-Verify Signatures Before Spending Gas)

```ts
import {
  createDemoAgentClient,
  verifyDeliveryAckSignature,
  verifyReceiveWithAuthorizationSignature,
  type Address,
  type Hex,
  type SignedEIP3009Authorization,
} from "@compute402/web3";

const relayer = createDemoAgentClient(process.env.HOST_RELAYER_PRIVATE_KEY as Hex);

// Step 1: Verify EIP-3009 auth off-chain, then lock USDC into Compute402Router
export async function lockIncomingRequest(
  requestId: Hex,
  nodeId: bigint,
  auth: SignedEIP3009Authorization
) {
  const isValidAuth = await verifyReceiveWithAuthorizationSignature(auth);
  if (!isValidAuth) {
    throw new Error("Invalid EIP-3009 ReceiveWithAuthorization signature");
  }

  // Pays AVAX gas as relayer; pulls USDC gaslessly from auth.from
  const lockTx = await relayer.lockEscrowWithAuthorization(requestId, nodeId, auth);
  return lockTx; // { hash, receipt, snowtraceUrl }
}

// Step 2: Verify client DeliveryAck off-chain, then capture 70/25/5 settlement
export async function settleCompletedRequest(
  requestId: Hex,
  nodeId: bigint,
  payer: Address,
  responseHash: Hex,
  clientAckSig: Hex
) {
  const isValidAck = await verifyDeliveryAckSignature({
    address: payer,
    requestId,
    responseHash,
    nodeId,
    signature: clientAckSig,
  });
  if (!isValidAck) {
    throw new Error("Invalid EIP-712 DeliveryAck signature");
  }

  const captureTx = await relayer.capturePayment(requestId, responseHash, clientAckSig);
  return captureTx; // { hash, receipt, snowtraceUrl }
}
```

### C. On-Chain Events for the SSE Telemetry Stream

Use `createCompute402PublicClient().watchContractEvent(...)` with `compute402RouterAbi` and `nodeRegistryAndVaultAbi`:

| Event Name | Contract | Key Args for SSE Stream |
| --- | --- | --- |
| `EscrowLocked` | `Compute402Router` (`FUJI_DEPLOYMENTS.router`) | `requestId`, `nodeId`, `payer`, `amountUsdc`, `expiresAt`, `viaEIP3009` |
| `PaymentCaptured` | `Compute402Router` (`FUJI_DEPLOYMENTS.router`) | `requestId`, `nodeId`, `responseHash`, `hostUsdc`, `shareholderUsdc`, `treasuryUsdc` |
| `EscrowRefunded` | `Compute402Router` (`FUJI_DEPLOYMENTS.router`) | `requestId`, `nodeId`, `payer`, `amountUsdc`, `triggeredBy` |
| `NodeSlashed` | `NodeRegistryAndVault` (`FUJI_DEPLOYMENTS.registry`) | `nodeId`, `caller`, `slashedAvax`, `shareholderPoolAvax`, `treasuryAvax` |

---

## 3. Handoff for Friend B (`/apps/web` — Next.js + `wagmi` v2)

> **Import rule:** Import React hooks from `"@compute402/web3/hooks"` (marked `"use client"`). Import constants, formatters, URL helpers, and `createDemoAgentClient` from `"@compute402/web3"`.

### Required `apps/web/.env.local` Keys

```bash
NEXT_PUBLIC_AVALANCHE_FUJI_RPC=https://api.avax-test.network/ext/bc/C/rpc
# Testnet-only burner key for 1-click stage demo wallet (NEVER use a mainnet key!)
NEXT_PUBLIC_DEMO_AGENT_PRIVATE_KEY=0x...
```

### A. Investor Dashboard Hooks

```tsx
"use client";

import {
  FUJI_DEPLOYMENTS,
  formatShares,
  formatUsdc,
  parseUsdc,
} from "@compute402/web3";
import {
  useApproveUsdc,
  useBuyShares,
  useClaimDividends,
  useClawbackUnvested,
  useNodeInfo,
  usePendingDividends,
  useShareBalance,
  useVestedAmount,
} from "@compute402/web3/hooks";

export function NodeInvestorPanel() {
  const nodeId = FUJI_DEPLOYMENTS.nodeAId; // 1n
  const { node } = useNodeInfo(nodeId);
  const { data: vestedUsdc } = useVestedAmount(nodeId);
  const { data: myShares } = useShareBalance(FUJI_DEPLOYMENTS.nodeARevenueToken);
  const { pendingUsdc, pendingAvax } = usePendingDividends(
    FUJI_DEPLOYMENTS.nodeARevenueToken
  );

  const { approveUsdc } = useApproveUsdc();
  const { buyWholeShares, isPending: isBuying } = useBuyShares();
  const { claimDividends, isPending: isClaiming } = useClaimDividends();
  const { clawbackUnvested, isPending: isClawingBack } = useClawbackUnvested();

  async function handleBuyOneShare() {
    await approveUsdc(FUJI_DEPLOYMENTS.registry, parseUsdc("0.10"));
    await buyWholeShares(nodeId, 1n);
  }

  async function handleClaim() {
    await claimDividends(FUJI_DEPLOYMENTS.nodeARevenueToken);
  }

  async function handleClawbackAll() {
    if (!myShares || myShares === 0n) return;
    await clawbackUnvested(nodeId, myShares);
  }

  return (
    <div>
      <p>Status: {node?.isSlashed ? "SLASHED" : node?.isActive ? "ACTIVE" : "OFFLINE"}</p>
      <p>Vested IPO Proceeds: ${formatUsdc(vestedUsdc ?? 0n)} USDC</p>
      <p>My Shares: {formatShares(myShares ?? 0n)} G4060</p>
      <p>Pending USDC Dividends: ${formatUsdc(pendingUsdc)}</p>
      <p>Pending Slashed AVAX: {pendingAvax.toString()} wei</p>
      <button disabled={isBuying} onClick={handleBuyOneShare}>Buy 1 Share ($0.10)</button>
      <button disabled={isClaiming} onClick={handleClaim}>Claim Dividends</button>
      <button disabled={isClawingBack || !node?.isSlashed} onClick={handleClawbackAll}>
        Clawback Unvested Capital
      </button>
    </div>
  );
}
```

### B. Live Mission Control Activity Feed

```tsx
"use client";

import { useState } from "react";
import { formatUsdc, getSnowtraceTxUrl, type Hex } from "@compute402/web3";
import { useCompute402Events } from "@compute402/web3/hooks";

interface FeedItem {
  label: string;
  txUrl?: string;
}

export function MissionControlFeed() {
  const [items, setItems] = useState<FeedItem[]>([]);
  const push = (label: string, txHash: Hex | null) =>
    setItems((prev) => [
      { label, txUrl: txHash ? getSnowtraceTxUrl(txHash) : undefined },
      ...prev.slice(0, 19),
    ]);

  useCompute402Events({
    onEscrowLocked: (e) =>
      push(
        `Escrow Locked on Node #${e.nodeId} ($${formatUsdc(e.amountUsdc)} USDC, EIP-3009=${e.viaEIP3009})`,
        e.transactionHash
      ),
    onPaymentCaptured: (e) =>
      push(
        `Payment Captured on Node #${e.nodeId} (Host $${formatUsdc(e.hostUsdc)} / Shares $${formatUsdc(e.shareholderUsdc)} / Treasury $${formatUsdc(e.treasuryUsdc)})`,
        e.transactionHash
      ),
    onEscrowRefunded: (e) =>
      push(`Escrow Refunded on Node #${e.nodeId} ($${formatUsdc(e.amountUsdc)} USDC)`, e.transactionHash),
    onNodeSlashed: (e) =>
      push(`NODE #${e.nodeId} SLASHED! (${e.slashedAvax.toString()} wei AVAX)`, e.transactionHash),
    onSharesPurchased: (e) =>
      push(`Shares Purchased on Node #${e.nodeId} ($${formatUsdc(e.grossUsdc)} USDC)`, e.transactionHash),
    onDividendsClaimed: (e) =>
      push(`Dividends Claimed on Node #${e.nodeId} ($${formatUsdc(e.usdcAmount)} USDC)`, e.transactionHash),
    onUnvestedClawedBack: (e) =>
      push(
        `Unvested Capital Clawed Back on Node #${e.nodeId} ($${formatUsdc(e.unvestedUsdcReturned)} USDC)`,
        e.transactionHash
      ),
  });

  return (
    <ul>
      {items.map((item, i) => (
        <li key={i}>
          {item.label}{" "}
          {item.txUrl && (
            <a href={item.txUrl} target="_blank" rel="noreferrer">
              Snowtrace
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
```

### C. 1-Click Demo Agent Button (No MetaMask Popups on Stage)

```tsx
"use client";

import {
  FUJI_DEPLOYMENTS,
  createDemoAgentClient,
  generateRequestId,
  hashResponsePayload,
  type Hex,
} from "@compute402/web3";

export function OneClickDemoButton() {
  async function runOneClickHappyPath() {
    const pk = process.env.NEXT_PUBLIC_DEMO_AGENT_PRIVATE_KEY as Hex;
    const agent = createDemoAgentClient(pk, {
      rpcUrl: process.env.NEXT_PUBLIC_AVALANCHE_FUJI_RPC,
    });

    const requestId = generateRequestId();
    const auth = await agent.signGaslessEscrowAuth(2_000n); // $0.002 USDC, 0 gas
    const lockTx = await agent.lockEscrowWithAuthorization(
      requestId,
      FUJI_DEPLOYMENTS.nodeAId,
      auth
    );

    const responseHash = hashResponsePayload("Demo inference response from GIKI-RTX4060");
    const ackSig = await agent.signDeliveryAck(
      requestId,
      responseHash,
      FUJI_DEPLOYMENTS.nodeAId
    );
    const captureTx = await agent.capturePayment(requestId, responseHash, ackSig);

    console.log("Locked:", lockTx.snowtraceUrl);
    console.log("Captured:", captureTx.snowtraceUrl);
  }

  return <button onClick={runOneClickHappyPath}>Run 1-Click x402 Inference ($0.002)</button>;
}
```

---

## 4. 4-Act Stage Demo Runbook & 1-Command Reset Between Judges

### Pre-Flight Verification (Zero Gas)
Run inside `packages/web3` before stepping on stage:

```bash
npm run smoke-test
```

Confirm output prints **`PRE-FLIGHT READY FOR STAGE DEMO`** (checks `escrowTTL === 8s`, Node 1 & Node 2 active with `>= 0.2 AVAX` bond, Node 1 `consecutiveFailures === 0`, `G4060` supply `> 0`, AVAX/USDC wallet runway, and off-chain EIP-3009 + EIP-712 parity).

To execute one real `$0.002` Fuji Act 1 settlement end-to-end with Snowtrace links:

```bash
npm run smoke-test -- --live
```

### Live 4-Act Stage Sequence
1. **Act 1 — Gasless Happy Path (Node 1: `GIKI-RTX4060-Hostel11`):**
   - Agent signs gasless EIP-3009 `ReceiveWithAuthorization` (`$0.002` USDC) -> Host locks escrow -> Returns inference -> Agent signs EIP-712 `DeliveryAck` -> Router captures & splits **70% Host / 25% `G4060` Shareholders / 5% Treasury**.
   - Show milestone vesting jumping **+25%** (`$0.002 / $0.008`) and live `pendingDividends` ticking up on `G4060`.
2. **Act 2 — Kill-Switch Timeout (8s TTL) & Seamless Failover (Node 2: `Islamabad-RTX4090-Backup`):**
   - Trigger kill-switch on Node 1 -> Lock escrow on Node 1 -> Wait 8s -> SDK calls `refundExpired(requestId)` (100% USDC returned to payer; Node 1 `consecutiveFailures` increments to `1`).
   - SDK automatically fails over to Node 2 (`nodeId = 2n`), locks, delivers, and captures without user intervention.
3. **Act 3 — 3-Strike Permissionless Slash:**
   - Trigger 2 more expired refunds on Node 1 (`consecutiveFailures === 3`).
   - Call `slashNode(1n)` -> **50%** of Node 1's AVAX bond is slashed (**90%** distributed to `G4060` shareholders as AVAX dividends, **10%** to treasury), Node 1 flips to `isSlashed = true, isActive = false`, and unvested IPO USDC is snapshotted.
4. **Act 4 — Investor Capital Protection (Clawback):**
   - Shareholder clicks **Clawback Unvested Capital** (`clawbackUnvested(1n, shareBalance)`), burning `G4060` shares to reclaim pro-rata unvested IPO USDC **plus** all accrued USDC compute dividends and slashed AVAX compensation in a single atomic transaction.

### 1-Command Reset Between Judge Panels
Run inside `/contracts`:

```bash
forge script script/ResetDemo.s.sol:ResetDemo --rpc-url fuji --broadcast -vvvv
```

What `ResetDemo` automates:
- Finishes clawback for any remaining deployer-held shares on a slashed node,
- Tops up the exact AVAX bond deficit back to `0.2 AVAX` and calls `topUpBondAndReactivate`,
- Restores `escrowTTL = 8` seconds on `Compute402Router`,
- Re-seeds `2` whole `G4060` shares (`$0.20` USDC) on Node 1 if `totalSupply == 0`.

> **Important if an external MetaMask / investor wallet bought shares during a judge demo:**
> `ResetDemo` intentionally reverts with `ExternalSharesRemain` if a non-deployer wallet still holds shares on a slashed node after a partial clawback (because `topUpBondAndReactivate` requires `totalSupply == 0` for a clean IPO reset). Have that external investor wallet call `clawbackUnvested(nodeId, shareBalance)` (via the UI button) first, then re-run `ResetDemo`.
