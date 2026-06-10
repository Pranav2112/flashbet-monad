# BetStream — Live Prediction Market UI

AI-generated micro-markets on live games. Instant settlement on Monad.

## Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 14 (App Router) |
| Styling | Tailwind CSS |
| Animation | Framer Motion |
| State | Zustand |
| Web3 | wagmi v2 + viem |
| Primitives | Radix UI (Dialog, Progress, Tooltip) |
| Icons | Lucide React |
| Real-time | Socket.io client (ready to wire) |

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Project structure

```
betstream/
├── app/
│   ├── globals.css       # Base styles, animations, utilities
│   ├── layout.tsx        # Root layout + fonts
│   └── page.tsx          # Main page — assembles all panels
│
├── components/
│   ├── layout/
│   │   └── Navbar.tsx          # Top bar: logo, wallet, notifications
│   ├── feed/
│   │   ├── LiveFeed.tsx        # Video feed area + event ticker
│   │   └── Scoreboard.tsx      # Live score + clock
│   ├── betting/
│   │   ├── MarketCard.tsx      # Single AI market card with countdown
│   │   ├── MarketsList.tsx     # Sidebar list of markets
│   │   └── BetSlip.tsx         # Modal: select outcome + place bet
│   └── wallet/
│       └── WalletPanel.tsx     # Balance, bet history, deposit/withdraw
│
├── store/
│   └── app-store.ts      # Zustand global state
│
├── lib/
│   ├── mock-data.ts       # Realistic mock game + markets + bets
│   └── utils.ts           # cn() helper
│
└── types/
    └── index.ts           # All TypeScript interfaces
```

## Wiring to your backend

### 1. Real-time markets (Socket.io)
In `store/app-store.ts`, add a socket connection that pushes new markets:

```ts
import { io } from "socket.io-client";
const socket = io(process.env.NEXT_PUBLIC_WS_URL!);
socket.on("market:new", (market: Market) => {
  useAppStore.setState((s) => ({ markets: [market, ...s.markets] }));
});
```

### 2. Live game state
Same socket, listen for `game:state` events and update `gameState`.

### 3. Wallet connection (wagmi)
Replace the mock `connectWallet()` call in `Navbar.tsx` with wagmi's `useConnect()` hook.
The Monad chain config goes in a `lib/wagmi-config.ts`:

```ts
import { createConfig, http } from "wagmi";
import { defineChain } from "viem";

export const monad = defineChain({
  id: 10143, // Monad testnet
  name: "Monad Testnet",
  nativeCurrency: { name: "MON", symbol: "MON", decimals: 18 },
  rpcUrls: { default: { http: ["https://testnet-rpc.monad.xyz"] } },
});
```

### 4. Contract calls (viem)
Replace `placeBet()` in `app-store.ts` with an actual contract write:

```ts
import { writeContract } from "wagmi/actions";
await writeContract(config, {
  address: BETTING_MARKET_ADDRESS,
  abi: BettingMarketABI,
  functionName: "placeBet",
  args: [marketId, outcomeId],
  value: amount,
});
```

### 5. Live video
Replace `FeedPlaceholder` in `LiveFeed.tsx` with an HLS player:

```bash
npm install hls.js
```

```tsx
import Hls from "hls.js";
// Mount on a <video> ref, point at your HLS stream URL
```

## Design tokens

All colors are in `tailwind.config.ts`. Key ones:

- `accent` — `#00ff87` electric green (primary action color)
- `live` — `#ff3b3b` (live indicator, urgent states)
- `pending` — `#f5a623` (countdown urgency, warnings)
- `surface-1..5` — `#0a0a0a` → `#2a2a2a` (layered surfaces on black)
