import type { Request, Response } from "express";
import type { ProtocolTraceEvent } from "@compute402/sdk";
import { traceBuffer, recordTrace } from "./state.js";

const clients = new Set<Response>();

export function broadcastTrace(event: ProtocolTraceEvent): void {
  recordTrace(event);
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of clients) client.write(payload);
}

export function traceStream(req: Request, res: Response): void {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();
  res.write("retry: 1000\n\n");
  for (const event of traceBuffer.slice(-20)) res.write(`data: ${JSON.stringify(event)}\n\n`);
  clients.add(res);
  req.on("close", () => clients.delete(res));
}
