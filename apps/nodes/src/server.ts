import express from "express";
import cors, { type CorsOptions } from "cors";
import { config } from "./config.js";
import { router } from "./routes.js";
import { nodes } from "./state.js";
import { keccak256, toBytes } from "viem";

const app = express();

const rawOrigins = (process.env.FRONTEND_URL || "*").trim();
const allowedOrigins =
  rawOrigins === "*"
    ? "*"
    : rawOrigins
        .split(",")
        .map((origin) => origin.trim().replace(/\/$/, ""))
        .filter(Boolean);

const corsOptions: CorsOptions = {
  origin: allowedOrigins,
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Payment-TxHash",
    "X-Escrow-RequestId",
  ],
  exposedHeaders: [
    "PAYMENT-REQUIRED",
    "X-Payment-TxHash",
    "X-Escrow-RequestId",
  ],
};

// Application-level cors() handles both standard requests and OPTIONS preflights
app.use(cors(corsOptions));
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
      agentInference: "POST /api/agent/infer",
    },
  });
});

app.use(router);

setInterval(() => {
  for (const node of nodes) {
    if (node.killed) continue;
    node.lastHeartbeat = Date.now();
    node.heartbeatHash = keccak256(
      toBytes(`node-${node.nodeId}-${node.lastHeartbeat}`)
    );
  }
}, 10000);

app.listen(config.port, () => {
  console.log(`Compute402 nodes listening on port ${config.port}`);
});