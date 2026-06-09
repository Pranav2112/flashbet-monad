# FlashBet Agent Notes

## Project Overview

FlashBet is a Monad testnet hackathon demo for live in-game prediction markets. The backend simulates sports events, creates short on-chain YES/NO markets, resolves them through a trusted oracle wallet, and broadcasts updates over WebSocket.

## Folder Structure

- `contracts/src/`: Solidity contracts.
- `contracts/test/`: Hardhat JS tests and legacy Foundry tests.
- `contracts/scripts/deploy.js`: Hardhat deploy script for Monad testnet.
- `backend/`: Node.js oracle service and WebSocket broadcaster.
- `README.md`: Demo setup and runbook.

## Primary Commands

```bash
cd contracts
npm install
npm run compile
npm test
npm run deploy

cd ../backend
npm install
npm start
```

## Coding Style

- Keep contracts simple and demo-oriented.
- Use clear revert messages for user-facing failures.
- Do not hardcode private keys or deployed addresses.
- Prefer `.env` variables for network, wallet, and contract configuration.
- Keep terminal output judge-friendly and readable.

## Things Not To Change Without Good Reason

- Monad testnet chain ID: `10143`.
- WebSocket default port: `3001`.
- Trusted oracle model for hackathon demo.
- Scripted match feed. Do not require a real sports API for the core demo.
- Hardhat version: `2.26.0`.

## Demo Success Criteria

1. `npm run compile` passes in `contracts/`.
2. `npm test` passes in `contracts/`.
3. Contracts deploy to Monad testnet with `npm run deploy`.
4. Backend starts with `npm start`.
5. WebSocket broadcasts match registration, match events, market creation, resolution, and claim-related events.
6. No secrets are committed.
