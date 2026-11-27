import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { router } from "./routes.js";
import { broadcastTrace } from "./sse.js";
import { nodes } from "./state.js";
import { keccak256, toBytes } from "viem";

const app = express();
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "OPTIONS"],
  exposedHeaders: ["PAYMENT-REQUIRED", "X-Payment-TxHash", "X-Escrow-RequestId"]
}));
app.use(express.json());
app.get("/", (_req, res) => {
  res.json({
    name: "Compute402 GPU Node API",
    status: "ok",
    chainId: config.chainId,
    endpoints: {
      health: "/api/health",
      nodes: "/api/nodes",
      traceStream: "/api/trace/stream",
      agentInference: "POST /api/agent/infer"
    }
  });
});
app.use(router);

setInterval(() => {
  for (const node of nodes) {
    if (node.killed) continue;
    node.lastHeartbeat = Date.now();
    node.heartbeatHash = keccak256(toBytes(`node-${node.nodeId}-${node.lastHeartbeat}`));
  }
}, 10000);

app.listen(config.port, () => {
  console.log(`Compute402 nodes listening on port ${config.port}`);
});
