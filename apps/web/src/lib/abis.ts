export const ERC20_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
] as const;

export const COMPUTE402_ROUTER_ABI = [
  {
    type: "function",
    name: "usdc",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "registry",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "treasury",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "escrowTTL",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint64" }],
  },
  {
    type: "function",
    name: "lockEscrow",
    stateMutability: "nonpayable",
    inputs: [
      { name: "requestId", type: "bytes32" },
      { name: "nodeId", type: "uint256" },
      { name: "amountUsdc", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "capturePayment",
    stateMutability: "nonpayable",
    inputs: [
      { name: "requestId", type: "bytes32" },
      { name: "responseHash", type: "bytes32" },
      { name: "clientAckSig", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "refundExpired",
    stateMutability: "nonpayable",
    inputs: [{ name: "requestId", type: "bytes32" }],
    outputs: [],
  },
] as const;

export const NODE_REGISTRY_AND_VAULT_ABI = [
  {
    type: "function",
    name: "nextNodeId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "minBond",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "treasury",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }],
  },
  {
    type: "function",
    name: "getNode",
    stateMutability: "view",
    inputs: [{ name: "nodeId", type: "uint256" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "host", type: "address" },
          { name: "revenueToken", type: "address" },
          { name: "metadataURI", type: "string" },
          { name: "avaxBond", type: "uint256" },
          { name: "maxShares", type: "uint256" },
          { name: "sharesSold", type: "uint256" },
          { name: "sharePriceUsdc", type: "uint256" },
          { name: "totalRaisedNetUsdc", type: "uint256" },
          { name: "hostWithdrawnUsdc", type: "uint256" },
          { name: "totalProtocolRevenue", type: "uint256" },
          { name: "targetRevenueForFullVest", type: "uint256" },
          { name: "completedInferences", type: "uint256" },
          { name: "remainingUnvestedUsdc", type: "uint256" },
          { name: "consecutiveFailures", type: "uint8" },
          { name: "isActive", type: "bool" },
          { name: "isSlashed", type: "bool" },
          { name: "hasClawbackOccurred", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "vestedAmount",
    stateMutability: "view",
    inputs: [{ name: "nodeId", type: "uint256" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "registerNode",
    stateMutability: "payable",
    inputs: [
      { name: "metadataURI", type: "string" },
      { name: "tokenName", type: "string" },
      { name: "tokenSymbol", type: "string" },
      { name: "maxShares", type: "uint256" },
      { name: "sharePriceUsdc", type: "uint256" },
      { name: "targetRevenueForFullVest", type: "uint256" },
    ],
    outputs: [{ name: "nodeId", type: "uint256" }],
  },
  {
    type: "function",
    name: "buyShares",
    stateMutability: "nonpayable",
    inputs: [
      { name: "nodeId", type: "uint256" },
      { name: "shareAmount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "slashNode",
    stateMutability: "nonpayable",
    inputs: [{ name: "nodeId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "clawbackUnvested",
    stateMutability: "nonpayable",
    inputs: [
      { name: "nodeId", type: "uint256" },
      { name: "shareAmount", type: "uint256" },
    ],
    outputs: [],
  },
] as const;

export const NODE_REVENUE_TOKEN_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalSupply",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "pendingDividends",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [
      { name: "pendingUsdc", type: "uint256" },
      { name: "pendingAvax", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "claimDividends",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [
      { name: "usdcAmount", type: "uint256" },
      { name: "avaxAmount", type: "uint256" },
    ],
  },
] as const;
