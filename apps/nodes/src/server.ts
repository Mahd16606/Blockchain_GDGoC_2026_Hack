import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { router } from "./routes.js";
import { broadcastTrace } from "./sse.js";
import { nodes } from "./state.js";
import { keccak256, toBytes } from "viem";

const app = express();
app.use(cors({
  origin: config.frontEndUrl ? [config.frontEndUrl] : true,
  methods: ["GET", "POST", "OPTIONS"]
}));
app.use(express.json());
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
