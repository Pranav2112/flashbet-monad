# FlashBet Protocol

Live in-game prediction markets on Monad testnet. A scripted match feed creates short on-chain YES/NO betting markets, an oracle wallet resolves them, and the backend broadcasts every step over WebSocket.

## Pitch

FlashBet turns live sports moments into micro prediction markets:

1. A match event happens, like a penalty.
2. The backend oracle creates an on-chain market.
3. Users bet YES or NO with testnet MON.
4. The oracle resolves the result.
5. Winners claim parimutuel payouts.

Built for Monad Blitz NYC. Keep the demo fast, visible, and on-chain.

## Stack

- Contracts: Solidity + Hardhat `2.26.0`
- Network: Monad testnet
- Backend: Node.js, ethers v6, WebSocket
- Demo feed: scripted, no sports API required

## Project Structure

```text
flashbet-project/
  contracts/
    src/
      BetMarket.sol
      MatchRegistry.sol
      OracleManager.sol
    test/
      BetMarket.hardhat.js
      BetMarket.t.sol
    scripts/
      deploy.js
    hardhat.config.js
    package.json
    .env.example
  backend/
    index.js
    package.json
    .env.example
  setup.sh
```

The Foundry files are still present, but the main workflow is now Hardhat.

## Monad Testnet

```text
Network Name: Monad Testnet
RPC URL:      https://testnet-rpc.monad.xyz
Chain ID:     10143
Currency:     MON
Explorer:     https://testnet.monadexplorer.com
```

Faucet: https://faucet.monad.xyz

## Quick Start

### 1. Install dependencies

In Git Bash from the project root:

```bash
bash setup.sh
```

Or in PowerShell:

```powershell
cd C:\Users\prana\flashbet-project\flashbet-project\contracts
npm install
npm run check

cd ..\backend
npm install
```

### 2. Configure contract deployment

```powershell
cd C:\Users\prana\flashbet-project\flashbet-project\contracts
copy .env.example .env
```

Edit `contracts/.env`:

```text
PRIVATE_KEY=your_burner_private_key
ORACLE_ADDRESS=your_oracle_wallet_address
FEE_BPS=200
MONAD_RPC=https://testnet-rpc.monad.xyz
```

Use a burner wallet. Do not commit private keys.

### 3. Compile and test

```powershell
cd C:\Users\prana\flashbet-project\flashbet-project\contracts
npm run compile
npm test
```

### 4. Deploy to Monad testnet

```powershell
cd C:\Users\prana\flashbet-project\flashbet-project\contracts
npm run deploy
```

The deploy script prints:

```text
BET_MARKET_ADDRESS=...
MATCH_REGISTRY_ADDRESS=...
ORACLE_MANAGER_ADDRESS=...
```

### 5. Configure backend

```powershell
cd C:\Users\prana\flashbet-project\flashbet-project\backend
copy .env.example .env
```

Edit `backend/.env`:

```text
PRIVATE_KEY=your_burner_private_key
BET_MARKET_ADDRESS=deployed_bet_market
MATCH_REGISTRY_ADDRESS=deployed_match_registry
ORACLE_MANAGER_ADDRESS=deployed_oracle_manager
MONAD_RPC=https://testnet-rpc.monad.xyz
WS_PORT=3001
DEMO_AUTO_BET=true
DEMO_YES_STAKE=0.01
DEMO_NO_STAKE=0.005
```

### 6. Start the demo backend

```powershell
cd C:\Users\prana\flashbet-project\flashbet-project\backend
npm start
```

Frontend connects to:

```text
ws://localhost:3001
```

## Demo Flow

The backend runs a scripted Brazil vs Argentina football match. No live sports API is required.

The script registers a match on-chain, starts kickoff, emits football events, creates markets for corner/penalty/free-kick moments, auto-places small YES and NO demo bets when `DEMO_AUTO_BET=true`, resolves each market through the oracle wallet, updates the score, and auto-claims winnings when possible.

The backend broadcasts:

- `SNAPSHOT`
- `MATCH_REGISTERED`
- `MATCH_STARTED`
- `MATCH_EVENT`
- `BET_CREATED`
- `DEMO_BET_PLACED`
- `BET_PLACED_ONCHAIN`
- `BET_RESOLVED`
- `GOAL_SCORED`
- `DEMO_WINNINGS_CLAIMED`
- `WINNINGS_CLAIMED`
- `HALFTIME`
- `FULLTIME`

Every on-chain step includes a transaction hash and Monad explorer URL where applicable.

## Payout Formula

```text
totalPool  = totalYes + totalNo
fee        = totalPool * feeBps / 10000
netPool    = totalPool - fee
userPayout = userStake * netPool / winningSideTotal
```

Example: 1 MON YES and 1 MON NO, YES wins with a 2% fee.

```text
pool = 2
fee = 0.04
netPool = 1.96
payout = 1.96 MON
```

## Troubleshooting

- `Missing PRIVATE_KEY`: create `.env` in `contracts/` or `backend/`.
- `insufficient funds`: fund the deployer/oracle wallet with testnet MON.
- `not oracle`: make sure `ORACLE_ADDRESS` is the wallet used by the backend.
- `network connection`: confirm Monad RPC is reachable.
- `port in use`: change `WS_PORT` in `backend/.env`.

## Useful Commands

```powershell
cd contracts
npm run compile
npm test
npm run deploy

cd ..\backend
npm start
npm run dev
```
