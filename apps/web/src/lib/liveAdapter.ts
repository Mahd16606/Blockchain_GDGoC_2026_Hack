import type {
  Compute402Snapshot,
  ExecutePromptCallbacks,
  ExecutePromptResult,
  GpuNode,
  ICompute402Adapter,
  RegisterNodeInput,
  TxActionResult,
} from "@/lib/types";

/**
 * Live Avalanche Fuji + x402 Node Adapter (stubbed for teammate integration).
 *
 * Flip `NEXT_PUBLIC_USE_MOCK=false` in `.env.local` once contract hooks and
 * Node A / Node B SSE inference endpoints are deployed.
 */
class LiveCompute402Adapter implements ICompute402Adapter {
  async getInitialSnapshot(): Promise<Compute402Snapshot> {
    // TODO: Hydrate active nodes from OperatorRegistry on Avalanche Fuji (43113),
    // wallet USDC/AVAX balances & ERC-1155 GPU shares from ComputeEquityVault,
    // and protocol telemetry from indexer / subgraph.
    throw new Error(
      "LiveCompute402Adapter.getInitialSnapshot is not wired yet. Set NEXT_PUBLIC_USE_MOCK=true for Demo Mode."
    );
  }

  async executePrompt(
    prompt: string,
    callbacks: ExecutePromptCallbacks
  ): Promise<ExecutePromptResult> {
    void prompt;
    void callbacks;
    // TODO: Call @compute402/sdk client against Node A / Node B SSE endpoints:
    // 1. Receive HTTP 402 payment requirement header
    // 2. Lock $0.002 USDC in ComputeEscrow (8s TTL)
    // 3. Stream tokens from primary node or auto-failover on HTTP 504
    // 4. Verify EIP-712 DeliveryAck and settle 70/25/5 or call refundExpired()
    throw new Error(
      "LiveCompute402Adapter.executePrompt is not wired yet. Set NEXT_PUBLIC_USE_MOCK=true for Demo Mode."
    );
  }

  async setNodeLoadShedding(
    nodeId: string,
    killed: boolean
  ): Promise<Compute402Snapshot> {
    void nodeId;
    void killed;
    // TODO: Trigger chaos endpoint on Node A (/admin/chaos/load-shedding) for live demo.
    throw new Error(
      "LiveCompute402Adapter.setNodeLoadShedding is not wired yet."
    );
  }

  async buyShares(
    nodeId: string,
    amountUsdc: number
  ): Promise<TxActionResult> {
    void nodeId;
    void amountUsdc;
    // TODO: Approve USDC + call ComputeEquityVault.buyShares(nodeId, amountUsdc) on Fuji.
    throw new Error("LiveCompute402Adapter.buyShares is not wired yet.");
  }

  async claimDividends(
    nodeId?: string
  ): Promise<TxActionResult & { claimedUsdc: number }> {
    void nodeId;
    // TODO: Call ComputeEquityVault.claimDividends(nodeId) on Fuji.
    throw new Error("LiveCompute402Adapter.claimDividends is not wired yet.");
  }

  async slashNode(
    nodeId: string
  ): Promise<TxActionResult & { slashedAvax: number }> {
    void nodeId;
    // TODO: Call OperatorRegistry.slashOperator(nodeId) once consecutiveFailures >= 3.
    throw new Error("LiveCompute402Adapter.slashNode is not wired yet.");
  }

  async clawbackUnvested(
    nodeId: string
  ): Promise<TxActionResult & { recoveredUsdc: number }> {
    void nodeId;
    // TODO: Call ComputeEquityVault.clawbackUnvested(nodeId) on Fuji.
    throw new Error("LiveCompute402Adapter.clawbackUnvested is not wired yet.");
  }

  async registerNode(
    input: RegisterNodeInput
  ): Promise<TxActionResult & { node: GpuNode }> {
    void input;
    // TODO: Call OperatorRegistry.registerNode{value: 1 ether}(...) on Fuji.
    throw new Error("LiveCompute402Adapter.registerNode is not wired yet.");
  }

  async resetDemo(): Promise<Compute402Snapshot> {
    // TODO: Re-fetch live Fuji chain state.
    return this.getInitialSnapshot();
  }
}

export const liveAdapter: ICompute402Adapter = new LiveCompute402Adapter();
