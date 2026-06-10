# FlashBet Protocol

Live in-game prediction markets on Monad testnet. Real wallet betting — not just a demo.

## What it does

FlashBet creates live YES/NO prediction markets on-chain for real sports events. Since there are no live football feeds available for the hackathon, a scripted Brazil vs Argentina match runs with realistic events (penalties, corners, free kicks). 

**Users connect their MetaMask wallet, place real bets with MON, and claim winnings on-chain.**

1. A match event fires (e.g. "Penalty awarded to Brazil").
2. The oracle backend creates an on-chain market: "Will Brazil score this penalty?"
3. Users have **2 minutes** to bet YES or NO with real MON.
4. Oracle resolves the market after the window closes.
5. Winners claim their proportional share of the pool.

## Architecture

```
contracts/  — Solidity on Monad testnet (BetMarket, MatchRegistry, OracleManager)
backend/    — Node.js oracle: runs scripted match, creates/resolves markets, WebSocket
frontend/   — Next.js 14 + wagmi v2: wallet connection, live betting UI, claim flow
```

## Deployed Contracts (Monad Testnet)

| Contract | Address |
|---|---|
| BetMarket | `0xD304732cCa73F8a2AAd0bff2Ee17955706952D3F` |
| MatchRegistry | `0x3C01125f8f1D04542E94EC0CB566e6c4B76F4e0d` |
| OracleManager | `0xd214900e7d76bA36c3Ac814a6Cc85c8eeF368791` |

Explorer: https://testnet.monadexplorer.com

## How to run

### Prerequisites
- Node.js 18+
- MetaMask with Monad testnet configured
- Testnet MON ([Monad faucet](https://faucet.monad.xyz))

### Terminal 1 — Backend

```bash
cd backend
npm install
# Create .env from example and fill PRIVATE_KEY
cp .env.example .env
# Edit .env — set PRIVATE_KEY to the oracle burner wallet key
npm start
```

The backend will:
- Connect to Monad testnet
- Register the match on-chain
- Start the scripted match (takes ~2 minutes)
- Create betting markets every ~10-30s
- Seed demo YES/NO bets for liquidity
- Resolve markets after 120-second windows
- Broadcast all events over WebSocket on port 3001

### Terminal 2 — Frontend

```bash
cd frontend
npm install
# .env.local is already configured
npm run dev
```

Open http://localhost:3000

### User flow

1. Visit http://localhost:3000 — landing page shows sports categories
2. Click **Football** or **Bet Now** → goes to `/football`
3. Click **Connect Wallet** → MetaMask opens
4. When a market appears, click **Place Bet**
5. Choose YES or NO, enter amount (min 0.001 MON), confirm in MetaMask
6. When market resolves (after ~2 min), winning side shows **Claim** button
7. Click Claim → MetaMask → MON lands in your wallet

## Monad testnet config (add to MetaMask)

- Network name: Monad Testnet
- RPC: https://testnet-rpc.monad.xyz
- Chain ID: 10143
- Symbol: MON
- Explorer: https://testnet.monadexplorer.com

## Backend env

```env
PRIVATE_KEY=<oracle_burner_wallet_private_key>
BET_MARKET_ADDRESS=0xD304732cCa73F8a2AAd0bff2Ee17955706952D3F
MATCH_REGISTRY_ADDRESS=0x3C01125f8f1D04542E94EC0CB566e6c4B76F4e0d
ORACLE_MANAGER_ADDRESS=0xd214900e7d76bA36c3Ac814a6Cc85c8eeF368791
MONAD_RPC=https://monad-testnet.g.alchemy.com/v2/gE-dvKK0Y3-lbNL_ZsYZG
WS_PORT=3001
DEMO_AUTO_BET=true
DEMO_YES_STAKE=0.01
DEMO_NO_STAKE=0.005
```

## Troubleshooting

**Port 3001 in use:**
```powershell
Get-NetTCPConnection -LocalPort 3001 -State Listen
Stop-Process -Id <PID>
```

**Frontend stays CONNECTING:** Backend is not running or WS URL is wrong.

**"not oracle" error:** Private key in backend `.env` doesn't match the oracle address used during deploy.

**Transaction fails:** Check MON balance in MetaMask. Fund from faucet if needed.

## Smart contract security

- ReentrancyGuard on all value-transfer functions
- Pull payment model (users claim, contract never pushes)
- Oracle grace period with auto-cancellation if resolution missed
- Platform fee hard-capped at 5% (currently 2%)
- Parimutuel: your payout = your_stake × net_pool / winning_side_total
