export const BET_MARKET_ADDRESS =
  "0xFeC6f61C7afc6Dc96Ecc9887883Ed05514d23Dcc" as `0x${string}`;

export const BET_MARKET_ABI = [
  {
    name: "placeBet",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "betId", type: "uint256" },
      { name: "isYes", type: "bool" },
    ],
    outputs: [],
  },
  {
    name: "claimWinnings",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "betId", type: "uint256" }],
    outputs: [],
  },
  {
    name: "getUserPosition",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "betId", type: "uint256" },
      { name: "user", type: "address" },
    ],
    outputs: [
      { name: "yes", type: "uint256" },
      { name: "no", type: "uint256" },
      { name: "claimed", type: "bool" },
    ],
  },
  {
    name: "getMarket",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "betId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "id", type: "uint256" },
          { name: "question", type: "string" },
          { name: "eventType", type: "string" },
          { name: "teamName", type: "string" },
          { name: "matchId", type: "uint256" },
          { name: "elapsed", type: "uint32" },
          { name: "closesAt", type: "uint256" },
          { name: "resolvesBy", type: "uint256" },
          { name: "totalYes", type: "uint256" },
          { name: "totalNo", type: "uint256" },
          { name: "outcome", type: "bool" },
          { name: "status", type: "uint8" },
        ],
      },
    ],
  },
  {
    name: "quotePayout",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "betId", type: "uint256" },
      { name: "isYes", type: "bool" },
      { name: "stakeAmt", type: "uint256" },
    ],
    outputs: [
      { name: "payout", type: "uint256" },
      { name: "oddsX100", type: "uint256" },
    ],
  },
  {
    name: "timeLeft",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "betId", type: "uint256" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "isBettingOpen",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "betId", type: "uint256" }],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;
