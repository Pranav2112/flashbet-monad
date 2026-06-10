"use strict";

require("dotenv").config();

const { ethers } = require("ethers");
const WebSocket = require("ws");

const EXPLORER = "https://testnet.monadexplorer.com";

const CONFIG = {
  rpcUrl: process.env.MONAD_RPC || "https://testnet-rpc.monad.xyz",
  privateKey: normalizePrivateKey(process.env.PRIVATE_KEY || ""),
  betMarketAddress: process.env.BET_MARKET_ADDRESS || "",
  oracleManagerAddress: process.env.ORACLE_MANAGER_ADDRESS || "",
  wsPort: Number(process.env.WS_PORT || "3001"),
  autoBet: (process.env.DEMO_AUTO_BET || "true").toLowerCase() !== "false",
  yesStake: process.env.DEMO_YES_STAKE || "0.01",
  noStake: process.env.DEMO_NO_STAKE || "0.005",
};

const ORACLE_ABI = [
  "function registerMatch(string,string,string,string,uint256) returns (uint256)",
  "function updateMatchStatus(uint256,uint8)",
  "function updateScore(uint256,uint8,uint8,uint8,uint8)",
  "function createMarketAndRecord(string,string,string,uint256,uint32,uint256,string,string) returns (uint256)",
  "function recordMatchEvent(uint256,uint32,string,string,string,string)",
  "function resolveMarket(uint256,bool)",
  "event MatchRegisteredViaOracle(uint256 indexed matchId, string homeTeam, string awayTeam)",
  "event MarketCreatedViaOracle(uint256 indexed betId, uint256 indexed matchId, string eventType, string teamName, uint32 elapsed)",
  "event MarketResolvedViaOracle(uint256 indexed betId, bool outcome, address resolvedBy)",
];

const BET_MARKET_ABI = [
  "function placeBet(uint256 betId,bool isYes) payable",
  "function claimWinnings(uint256 betId)",
  "function getMarket(uint256) view returns (tuple(uint256 id,string question,string eventType,string teamName,uint256 matchId,uint32 elapsed,uint256 closesAt,uint256 resolvesBy,uint256 totalYes,uint256 totalNo,bool outcome,uint8 status))",
  "event BetPlaced(uint256 indexed betId,address indexed bettor,bool isYes,uint256 amount,uint256 newTotalYes,uint256 newTotalNo)",
  "event WinningsClaimed(uint256 indexed betId,address indexed bettor,uint256 payout)",
];

const MATCH = {
  homeTeam: "Brazil",
  awayTeam: "Argentina",
  competition: "Monad NYC Demo Cup",
  country: "USA",
};

// Full match script — events fire relative to match start
//
// TIMING DESIGN: betDuration=45s means each market resolves 50s after creation.
// All goals (scoreAfterResolve) fire inside that window, well before FULLTIME at 240s.
//
// Timeline (seconds from kickoff):
//  2s  → MATCH_MARKET open (outright, closes at 182s)
//  8s  → SHOT (no bet)
//  16s → CORNER open  → resolves 66s (no goal)
//  30s → PENALTY1 open → resolves 80s → GOAL 1-0
//  52s → FREEKICK open → resolves 102s → GOAL 1-1
//  110s→ HALFTIME
//  120s→ RED CARD
//  132s→ PENALTY2 open → resolves 182s → GOAL 2-1
//  185s→ MATCH_MARKET resolves → YES (Brazil) wins
//  240s→ FULLTIME   ← all goals already on-chain ✓
//
const SCRIPT = [
  // Full-match outright market — open for most of the match
  {
    delayMs: 2000,
    elapsed: 1,
    half: 1,
    type: "MATCH_MARKET",
    team: "Brazil",
    player: "",
    detail: "Full-match outright market",
    betDuration: 180,   // resolves at ~182s, well before FULLTIME at 240s
    outcome: true,      // Brazil wins (final 2-1)
    question: "Will Brazil win this match?",
  },
  {
    delayMs: 8000,
    elapsed: 7,
    half: 1,
    type: "SHOT",
    team: "Argentina",
    player: "Julian Alvarez",
    detail: "Shot saved at the near post",
  },
  {
    delayMs: 16000,
    elapsed: 14,
    half: 1,
    type: "CORNER",
    team: "Brazil",
    player: "Neymar",
    detail: "In-swinging corner from the left",
    betDuration: 45,    // resolves at ~66s — no goal
    outcome: false,
    question: "Will Brazil score from this corner?",
  },
  {
    delayMs: 30000,
    elapsed: 23,
    half: 1,
    type: "PENALTY",
    team: "Brazil",
    player: "Rodrygo",
    detail: "Penalty awarded after a VAR check",
    betDuration: 45,    // resolves at ~80s → GOAL 1-0
    outcome: true,
    question: "Will Brazil score this penalty?",
    scoreAfterResolve: { home: 1, away: 0 },
  },
  {
    delayMs: 52000,
    elapsed: 38,
    half: 1,
    type: "FREEKICK",
    team: "Argentina",
    player: "Lionel Messi",
    detail: "Dangerous free kick on the edge of the box",
    betDuration: 45,    // resolves at ~102s → GOAL 1-1
    outcome: true,
    question: "Will Argentina score from this free kick?",
    scoreAfterResolve: { home: 1, away: 1 },
  },
  {
    delayMs: 110000,
    elapsed: 45,
    half: 1,
    type: "HALFTIME",
  },
  {
    delayMs: 120000,
    elapsed: 61,
    half: 2,
    type: "RED_CARD",
    team: "Argentina",
    player: "Cuti Romero",
    detail: "Second yellow card — Argentina down to 10 men",
  },
  {
    delayMs: 132000,
    elapsed: 78,
    half: 2,
    type: "PENALTY",
    team: "Brazil",
    player: "Vinicius Jr",
    detail: "Late penalty with the match tied at 1-1",
    betDuration: 45,    // resolves at ~182s → GOAL 2-1
    outcome: true,
    question: "Will Brazil convert the late penalty?",
    scoreAfterResolve: { home: 2, away: 1 },
  },
  {
    delayMs: 240000,
    elapsed: 90,
    half: 2,
    type: "FULLTIME",   // fires at 240s — all resolutions done by ~185s ✓
  },
];

function normalizePrivateKey(key) {
  if (!key) return "";
  return key.startsWith("0x") ? key : `0x${key}`;
}

function txUrl(hash) {
  return `${EXPLORER}/tx/${hash}`;
}

function log(tag, message) {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`${ts} [${tag.padEnd(7)}] ${message}`);
}

function requireEnv() {
  const missing = [];
  if (!CONFIG.privateKey) missing.push("PRIVATE_KEY");
  if (!CONFIG.betMarketAddress) missing.push("BET_MARKET_ADDRESS");
  if (!CONFIG.oracleManagerAddress) missing.push("ORACLE_MANAGER_ADDRESS");
  if (missing.length) {
    throw new Error(`Missing env vars: ${missing.join(", ")}. Fill backend/.env after deploying.`);
  }
}

function parseEvent(receipt, contract, eventName) {
  for (const logEntry of receipt.logs) {
    try {
      const parsed = contract.interface.parseLog(logEntry);
      if (parsed && parsed.name === eventName) return parsed;
    } catch (_) {}
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Broadcaster — WebSocket server with state snapshot for reconnects
// ─────────────────────────────────────────────────────────────────────────────

class Broadcaster {
  constructor(port) {
    this.clients = new Set();
    this.matchSnapshot = null;
    this.marketsSnapshot = []; // keep live list of all markets
    this.wss = new WebSocket.Server({ port });

    this.wss.on("error", (error) => {
      if (error && error.code === "EADDRINUSE") {
        console.error(`\n[FATAL] WebSocket port ${port} already in use.`);
        console.error(`PowerShell: Get-NetTCPConnection -LocalPort ${port} -State Listen`);
        process.exit(1);
      }
      console.error(`[FATAL] WebSocket error: ${error.message}`);
      process.exit(1);
    });

    this.wss.on("connection", (ws) => {
      this.clients.add(ws);
      log("ws", `client connected (${this.clients.size})`);

      // Send full snapshot to new client: match state + all markets so far
      const snapshot = {
        ...(this.matchSnapshot || {}),
        markets: this.marketsSnapshot,
      };
      ws.send(JSON.stringify({ type: "SNAPSHOT", data: snapshot }));

      ws.on("close", () => this.clients.delete(ws));
      ws.on("error", () => this.clients.delete(ws));
    });

    log("ws", `listening on ws://localhost:${port}`);
  }

  setMatchSnapshot(data) {
    this.matchSnapshot = { ...(this.matchSnapshot || {}), ...data };
  }

  addMarketSnapshot(market) {
    const idx = this.marketsSnapshot.findIndex((m) => m.betId === market.betId);
    if (idx >= 0) {
      this.marketsSnapshot[idx] = { ...this.marketsSnapshot[idx], ...market };
    } else {
      this.marketsSnapshot.push(market);
    }
  }

  updateMarketSnapshot(betId, update) {
    const idx = this.marketsSnapshot.findIndex((m) => m.betId === betId);
    if (idx >= 0) this.marketsSnapshot[idx] = { ...this.marketsSnapshot[idx], ...update };
  }

  resetMarkets() {
    this.marketsSnapshot = [];
  }

  send(message) {
    const payload = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
    log("event", message.type + (message.betId !== undefined ? ` betId=${message.betId}` : ""));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Transaction queue — sequential to avoid nonce issues
// ─────────────────────────────────────────────────────────────────────────────

class TxQueue {
  constructor() {
    this.tail = Promise.resolve();
  }

  run(label, fn) {
    const next = this.tail.then(async () => {
      log("tx", `${label} sending`);
      const result = await fn();
      log("tx", `${label} confirmed`);
      return result;
    });
    this.tail = next.catch(() => {});
    return next;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DemoRunner — orchestrates one full match
// ─────────────────────────────────────────────────────────────────────────────

class DemoRunner {
  constructor({ oracle, betMarket, broadcaster, txQueue }) {
    this.oracle = oracle;
    this.betMarket = betMarket;
    this.broadcaster = broadcaster;
    this.txQueue = txQueue;
    this.matchId = null;
    this.homeScore = 0;
    this.awayScore = 0;
    this.timers = [];
  }

  clearTimers() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  async start() {
    this.homeScore = 0;
    this.awayScore = 0;
    this.broadcaster.resetMarkets();

    await this.registerMatch();
    await this.setLive();

    log("match", `kickoff: ${MATCH.homeTeam} vs ${MATCH.awayTeam}`);
    this.broadcaster.send({ type: "MATCH_STARTED", matchId: this.matchId });

    return new Promise((resolve) => {
      for (const event of SCRIPT) {
        const t = setTimeout(() => {
          this.handleScriptEvent(event).catch((err) => {
            log("error", `${event.type} failed: ${err.message}`);
          }).then(() => {
            if (event.type === "FULLTIME") resolve();
          });
        }, event.delayMs);
        this.timers.push(t);
      }
    });
  }

  async registerMatch() {
    const kickoff = Math.floor(Date.now() / 1000) + 10;
    const receipt = await this.txQueue.run("registerMatch", async () => {
      const tx = await this.oracle.registerMatch(
        MATCH.homeTeam, MATCH.awayTeam, MATCH.competition, MATCH.country, kickoff
      );
      return tx.wait();
    });
    const parsed = parseEvent(receipt, this.oracle, "MatchRegisteredViaOracle");
    this.matchId = parsed ? Number(parsed.args.matchId) : 0;
    log("chain", `match registered id=${this.matchId} tx=${receipt.hash}`);

    this.broadcaster.setMatchSnapshot({
      matchId: this.matchId, ...MATCH,
      homeScore: 0, awayScore: 0, status: "Scheduled",
    });
    this.broadcaster.send({
      type: "MATCH_REGISTERED", matchId: this.matchId, ...MATCH,
      txHash: receipt.hash, explorerUrl: txUrl(receipt.hash),
    });
  }

  async setLive() {
    await this.txQueue.run("setLive", async () => {
      const tx = await this.oracle.updateMatchStatus(this.matchId, 1);
      return tx.wait();
    });
    this.broadcaster.setMatchSnapshot({ status: "Live" });
  }

  async handleScriptEvent(event) {
    if (event.type === "HALFTIME") {
      await this.txQueue.run("setHalftime", async () => {
        const tx = await this.oracle.updateMatchStatus(this.matchId, 2);
        return tx.wait();
      });
      this.broadcaster.setMatchSnapshot({ status: "Halftime", homeScore: this.homeScore, awayScore: this.awayScore });
      this.broadcaster.send({ type: "HALFTIME", matchId: this.matchId, homeScore: this.homeScore, awayScore: this.awayScore });
      log("match", `halftime ${this.homeScore}-${this.awayScore}`);
      return;
    }

    if (event.type === "FULLTIME") {
      await this.txQueue.run("setFulltime", async () => {
        const tx = await this.oracle.updateMatchStatus(this.matchId, 3);
        return tx.wait();
      });
      this.broadcaster.setMatchSnapshot({ status: "Fulltime", homeScore: this.homeScore, awayScore: this.awayScore });
      this.broadcaster.send({ type: "FULLTIME", matchId: this.matchId, homeScore: this.homeScore, awayScore: this.awayScore });
      log("match", `fulltime ${this.homeScore}-${this.awayScore}`);
      return;
    }

    // Broadcast the event to feed
    this.broadcaster.send({
      type: "MATCH_EVENT", matchId: this.matchId,
      elapsed: event.elapsed, half: event.half,
      eventType: event.type, team: event.team || "",
      player: event.player || "", detail: event.detail || "",
      homeScore: this.homeScore, awayScore: this.awayScore,
    });

    // Update score on-chain
    await this.txQueue.run(`score ${event.elapsed}'`, async () => {
      const tx = await this.oracle.updateScore(
        this.matchId, this.homeScore, this.awayScore, event.elapsed, event.half
      );
      return tx.wait();
    });

    if (event.betDuration) {
      await this.createBetMarket(event);
    } else {
      await this.recordNonBetEvent(event);
    }
  }

  async recordNonBetEvent(event) {
    const receipt = await this.txQueue.run(`record ${event.type}`, async () => {
      const tx = await this.oracle.recordMatchEvent(
        this.matchId, event.elapsed, event.type,
        event.team || "", event.player || "", event.detail || ""
      );
      return tx.wait();
    });
    log("chain", `${event.type} recorded tx=${receipt.hash}`);
  }

  async createBetMarket(event) {
    log("market", `creating: ${event.question}`);
    const receipt = await this.txQueue.run(`create ${event.type} market`, async () => {
      const tx = await this.oracle.createMarketAndRecord(
        event.question, event.type, event.team || "Match",
        this.matchId, event.elapsed, event.betDuration,
        event.player || "", event.detail || ""
      );
      return tx.wait();
    });

    const parsed = parseEvent(receipt, this.oracle, "MarketCreatedViaOracle");
    const betId = parsed ? Number(parsed.args.betId) : 0;
    const closesAt = Math.floor(Date.now() / 1000) + event.betDuration;

    log("chain", `market created betId=${betId} tx=${receipt.hash}`);

    const marketData = {
      betId,
      matchId: this.matchId,
      question: event.question,
      eventType: event.type,
      team: event.team || "Match",
      player: event.player || "",
      elapsed: event.elapsed,
      duration: event.betDuration,
      closesAt: closesAt * 1000, // ms for frontend
      status: "open",
      yesAmount: 0,
      noAmount: 0,
      txHash: receipt.hash,
      explorerUrl: txUrl(receipt.hash),
    };

    // Save to snapshot so reconnecting clients see this market
    this.broadcaster.addMarketSnapshot(marketData);

    this.broadcaster.send({ type: "BET_CREATED", ...marketData });

    // Seed demo liquidity
    if (CONFIG.autoBet) {
      const yesReceipt = await this.placeDemoBet(betId, true, CONFIG.yesStake);
      const noReceipt = await this.placeDemoBet(betId, false, CONFIG.noStake);
    }

    // Schedule resolution after window closes
    const resolveAfterMs = (event.betDuration + 5) * 1000;
    const t = setTimeout(() => {
      this.resolveMarket(betId, event).catch((err) => {
        log("error", `resolve betId=${betId} failed: ${err.message}`);
      });
    }, resolveAfterMs);
    this.timers.push(t);
  }

  async placeDemoBet(betId, isYes, stake) {
    const side = isYes ? "YES" : "NO";
    let receipt;
    try {
      receipt = await this.txQueue.run(`bet ${side} ${betId}`, async () => {
        const tx = await this.betMarket.placeBet(betId, isYes, {
          value: ethers.parseEther(stake),
        });
        return tx.wait();
      });
    } catch (err) {
      log("warn", `bet ${side} ${betId} skipped: ${err.shortMessage || err.message}`);
      return null;
    }
    log("bet", `${side} ${stake} MON betId=${betId} tx=${receipt.hash}`);

    // Read updated totals from chain so frontend pool bars update immediately
    let totalYes = "0"; let totalNo = "0";
    try {
      const m = await this.betMarket.getMarket(betId);
      totalYes = ethers.formatEther(m.totalYes);
      totalNo  = ethers.formatEther(m.totalNo);
      this.broadcaster.updateMarketSnapshot(betId, {
        yesAmount: parseFloat(totalYes),
        noAmount:  parseFloat(totalNo),
      });
    } catch (_) {}

    this.broadcaster.send({
      type: "DEMO_BET_PLACED", betId, side, amount: stake,
      totalYes, totalNo,
      txHash: receipt.hash, explorerUrl: txUrl(receipt.hash),
    });
    return receipt;
  }

  async resolveMarket(betId, event) {
    const receipt = await this.txQueue.run(`resolve ${betId}`, async () => {
      const tx = await this.oracle.resolveMarket(betId, event.outcome);
      return tx.wait();
    });
    log("chain", `resolved betId=${betId} outcome=${event.outcome ? "YES" : "NO"} tx=${receipt.hash}`);

    const resolveData = {
      betId, outcome: event.outcome,
      winningSide: event.outcome ? "YES" : "NO",
      txHash: receipt.hash, explorerUrl: txUrl(receipt.hash),
    };

    // Update snapshot
    this.broadcaster.updateMarketSnapshot(betId, {
      status: "resolved",
      winningSide: resolveData.winningSide,
    });

    this.broadcaster.send({ type: "BET_RESOLVED", ...resolveData });

    if (event.scoreAfterResolve) {
      this.homeScore = event.scoreAfterResolve.home;
      this.awayScore = event.scoreAfterResolve.away;
      await this.txQueue.run(`goal score ${this.homeScore}-${this.awayScore}`, async () => {
        const tx = await this.oracle.updateScore(
          this.matchId, this.homeScore, this.awayScore, event.elapsed, event.half
        );
        return tx.wait();
      });
      this.broadcaster.setMatchSnapshot({ homeScore: this.homeScore, awayScore: this.awayScore });
      this.broadcaster.send({
        type: "GOAL_SCORED", matchId: this.matchId,
        team: event.team, player: event.player,
        homeScore: this.homeScore, awayScore: this.awayScore,
      });
      log("match", `GOAL ${MATCH.homeTeam} ${this.homeScore}-${this.awayScore} ${MATCH.awayTeam}`);
    }

    // NOTE: We do NOT auto-claim demo winnings here.
    // The oracle wallet's demo stakes are intentionally left unclaimed so the
    // full net pool stays in the contract for real users to claim from.
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// On-chain event monitor — reflects real user bets back to all clients
// ─────────────────────────────────────────────────────────────────────────────

function startOnchainMonitor(betMarket, broadcaster) {
  betMarket.on("BetPlaced", (betId, bettor, isYes, amount, totalYes, totalNo, event) => {
    const betIdNum = Number(betId);
    const update = {
      yesAmount: parseFloat(ethers.formatEther(totalYes)),
      noAmount: parseFloat(ethers.formatEther(totalNo)),
    };
    broadcaster.updateMarketSnapshot(betIdNum, update);
    broadcaster.send({
      type: "BET_PLACED_ONCHAIN",
      betId: betIdNum,
      bettor,
      isYes,
      side: isYes ? "YES" : "NO",
      amount: ethers.formatEther(amount),
      totalYes: ethers.formatEther(totalYes),
      totalNo: ethers.formatEther(totalNo),
      txHash: event.log.transactionHash,
      explorerUrl: txUrl(event.log.transactionHash),
    });
  });

  betMarket.on("WinningsClaimed", (betId, bettor, payout, event) => {
    broadcaster.send({
      type: "WINNINGS_CLAIMED",
      betId: Number(betId),
      bettor,
      payout: ethers.formatEther(payout),
      txHash: event.log.transactionHash,
      explorerUrl: txUrl(event.log.transactionHash),
    });
  });

  log("monitor", "watching BetPlaced + WinningsClaimed on-chain");
}

// ─────────────────────────────────────────────────────────────────────────────
// Main — starts and loops the match indefinitely
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  requireEnv();

  console.log("\nFlashBet demo backend");
  console.log("─────────────────────");

  const provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl);
  const wallet = new ethers.Wallet(CONFIG.privateKey, provider);
  const signer = new ethers.NonceManager(wallet);
  const network = await provider.getNetwork();
  const balance = await provider.getBalance(wallet.address);

  log("net",    `chainId=${network.chainId}`);
  log("wallet", wallet.address);
  log("wallet", `${ethers.formatEther(balance)} MON`);

  if (balance < ethers.parseEther("0.1")) {
    log("warn", "Low balance — fund this wallet for demo bets to work");
  }

  const oracle    = new ethers.Contract(CONFIG.oracleManagerAddress, ORACLE_ABI, signer);
  const betMarket = new ethers.Contract(CONFIG.betMarketAddress, BET_MARKET_ABI, signer);
  const broadcaster = new Broadcaster(CONFIG.wsPort);
  const txQueue   = new TxQueue();

  startOnchainMonitor(betMarket, broadcaster);

  // Loop match indefinitely — restarts 30s after fulltime
  let iteration = 0;
  while (true) {
    iteration++;
    log("match", `=== Match iteration ${iteration} starting ===`);

    const runner = new DemoRunner({ oracle, betMarket, broadcaster, txQueue });
    try {
      await runner.start();
      log("match", "Match complete. Restarting in 30s...");
      broadcaster.send({ type: "MATCH_RESTARTING", message: "Next match starts in 30 seconds" });
    } catch (err) {
      log("error", `Match runner crashed: ${err.message}`);
      runner.clearTimers();
    }

    await new Promise((r) => setTimeout(r, 30000));
  }
}

main().catch((err) => {
  console.error(`\n[FATAL] ${err.shortMessage || err.message}`);
  process.exit(1);
});
