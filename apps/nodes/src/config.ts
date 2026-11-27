import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 4000),
  chainId: 43113 as const,
  rpcUrl: process.env.FUJI_RPC_URL ?? "https://api.avax-test.network/ext/bc/C/rpc",
  routerAddress: (process.env.ROUTER_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`,
  registryAddress: (process.env.REGISTRY_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`,
  revenueTokenAddress: (process.env.REVENUE_TOKEN_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`,
  usdcAddress: (process.env.USDC_ADDRESS ?? "0x5425890298aed601595a70AB815c96711a31Bc65") as `0x${string}`,
  operatorAddress: (process.env.OPERATOR_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`,
  operatorPrivateKey: process.env.OPERATOR_PRIVATE_KEY as `0x${string}` | undefined,
  agentPrivateKey: process.env.AGENT_PRIVATE_KEY as `0x${string}` | undefined,
  groqApiKey: process.env.GROQ_API_KEY,
  geminiApiKey: process.env.GEMINI_API_KEY,
  ollamaUrl: process.env.OLLAMA_URL,
  frontEndUrl: process.env.FRONTEND_URL,
  simulationMode: (process.env.DEMO_SIMULATION_MODE ?? "true").toLowerCase() === "true"
};
