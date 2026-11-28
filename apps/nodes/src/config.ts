import "dotenv/config";

function envOrUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export const config = {
  port: Number(envOrUndefined(process.env.PORT) ?? 4000),
  chainId: 43113 as const,
  rpcUrl: envOrUndefined(process.env.FUJI_RPC_URL) ?? "https://api.avax-test.network/ext/bc/C/rpc",
  routerAddress: (envOrUndefined(process.env.ROUTER_ADDRESS) ?? "0xF5b978164b719d8CffDaEbE480359A08b3E0d83B") as `0x${string}`,
  registryAddress: (envOrUndefined(process.env.REGISTRY_ADDRESS) ?? "0x56FE6B5f3646Dd3b6880291aD3F897d3Bc26cED9") as `0x${string}`,
  revenueTokenAddress: (envOrUndefined(process.env.REVENUE_TOKEN_ADDRESS) ?? "0x5B6C947cBd0196DFdc55FdC32e1DbED143d5F373") as `0x${string}`,
  usdcAddress: (envOrUndefined(process.env.USDC_ADDRESS) ?? "0x0DC21BC674aF456411D98d01E79Ed98e7eaDFbe6") as `0x${string}`,
  operatorAddress: (envOrUndefined(process.env.OPERATOR_ADDRESS) ?? "0xBC86D78aD3c807cb9bfC1Ae6212164937c8FBa09") as `0x${string}`,
  operatorPrivateKey: envOrUndefined(process.env.OPERATOR_PRIVATE_KEY) as `0x${string}` | undefined,
  agentPrivateKey: envOrUndefined(process.env.AGENT_PRIVATE_KEY) as `0x${string}` | undefined,
  groqApiKey: envOrUndefined(process.env.GROQ_API_KEY),
  geminiApiKey: envOrUndefined(process.env.GEMINI_API_KEY),
  ollamaUrl: envOrUndefined(process.env.OLLAMA_URL),
  frontEndUrl: envOrUndefined(process.env.FRONTEND_URL),
  simulationMode: (envOrUndefined(process.env.DEMO_SIMULATION_MODE) ?? "true").toLowerCase() === "true"
};
