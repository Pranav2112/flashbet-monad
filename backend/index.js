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

const SCRIPT = [
  {
    delayMs: 4000,
    elapsed: 7,
    half: 1,
    type: "SHOT",
    team: "Argentina",
    player: "Julian Alvarez",
    detail: "Shot saved at the near post",
  },
  {
    delayMs: 9000,
    elapsed: 14,
    half: 1,
    type: "CORNER",
    team: "Brazil",
    player: "Neymar",
    detail: "In-swinging corner from the left",
    betDuration: 75,
    outcome: false,
    question: "Will Brazil score from this corner?",
  },
  {
    delayMs: 18000,
    elapsed: 23,
    half: 1,
    type: "PENALTY",
    team: "Brazil",
    player: "Rodrygo",
    detail: "Penalty awarded after a VAR check",
    betDuration: 75,
    outcome: true,
    question: "Will Brazil score this penalty?",
    scoreAfterResolve: { home: 1, away: 0 },
  },
  {
    delayMs: 35000,
    elapsed: 41,
    half: 1,
    type: "FREEKICK",
    team: "Argentina",
    player: "Lionel Messi",
    detail: "Dangerous free kick on the edge of the box",
    betDuration: 75,
    outcome: true,
    question: "Will Argentina score from this free kick?",
    scoreAfterResolve: { home: 1, away: 1 },
  },
  {
    delayMs: 59000,
    elapsed: 45,
    half: 1,
    type: "HALFTIME",
  },
  {
    delayMs: 67000,
    elapsed: 61,
    half: 2,
    type: "RED_CARD",
    team: "Argentina",
    player: "Cuti Romero",
    detail: "Second yellow card",
  },
  {
    delayMs: 76000,
    elapsed: 78,
    half: 2,
    type: "PENALTY",
    team: "Brazil",
    player: "Vinicius Jr",
    detail: "Late penalty with the match tied",
    betDuration: 75,
    outcome: true,
    question: "Will Brazil convert the late penalty?",
    scoreAfterResolve: { home: 2, away: 1 },
  },
  {
    delayMs: 105000,
    elapsed: 90,
    half: 2,
    type: "FULLTIME",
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
    } catch (_) {
      // Skip logs from other contracts.
    }
  }
  return null;
}

class Broadcaster {
  constructor(port) {
    this.clients = new Set();
    this.snapshot = null;
    this.wss = new WebSocket.Server({ port });

    this.wss.on("connection", (ws) => {
      this.clients.add(ws);
      log("ws", `client connected (${this.clients.size})`);
      if (this.snapshot) ws.send(JSON.stringify({ type: "SNAPSHOT", data: this.snapshot }));
      ws.on("close", () => this.clients.delete(ws));
      ws.on("error", () => this.clients.delete(ws));
    });

    log("ws", `listening on ws://localhost:${port}`);
  }

  setSnapshot(snapshot) {
    this.snapshot = snapshot;
  }

  send(message) {
    const payload = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload);
    }
    log("event", message.type);
  }
}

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

class DemoRunner {
  constructor({ oracle, betMarket, broadcaster, txQueue }) {
    this.oracle = oracle;
    this.betMarket = betMarket;
    this.broadcaster = broadcaster;
    this.txQueue = txQueue;
    this.matchId = null;
    this.homeScore = 0;
    this.awayScore = 0;
  }

  async start() {
    await this.registerMatch();
    await this.setLive();

    log("match", `kickoff: ${MATCH.homeTeam} vs ${MATCH.awayTeam}`);
    this.broadcaster.send({ type: "MATCH_STARTED", matchId: this.matchId });

    for (const event of SCRIPT) {
      setTimeout(() => {
        this.handleScriptEvent(event).catch((error) => {
          log("error", `${event.type} failed: ${error.message}`);
        });
      }, event.delayMs);
    }
  }

  async registerMatch() {
    const kickoff = Math.floor(Date.now() / 1000) + 30;
    const receipt = await this.txQueue.run("registerMatch", async () => {
      const tx = await this.oracle.registerMatch(
        MATCH.homeTeam,
        MATCH.awayTeam,
        MATCH.competition,
        MATCH.country,
        kickoff
      );
      return tx.wait();
    });
    const parsed = parseEvent(receipt, this.oracle, "MatchRegisteredViaOracle");
    this.matchId = parsed ? Number(parsed.args.matchId) : 0;

    log("chain", `match registered id=${this.matchId} tx=${receipt.hash}`);
    this.broadcaster.setSnapshot({
      matchId: this.matchId,
      ...MATCH,
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      status: "Scheduled",
    });
    this.broadcaster.send({
      type: "MATCH_REGISTERED",
      matchId: this.matchId,
      ...MATCH,
      txHash: receipt.hash,
      explorerUrl: txUrl(receipt.hash),
    });
  }

  async setLive() {
    const receipt = await this.txQueue.run("setLive", async () => {
      const tx = await this.oracle.updateMatchStatus(this.matchId, 1);
      return tx.wait();
    });
    log("chain", `match live tx=${receipt.hash}`);
  }

  async handleScriptEvent(event) {
    if (event.type === "HALFTIME") {
      await this.txQueue.run("setHalftime", async () => {
        const tx = await this.oracle.updateMatchStatus(this.matchId, 2);
        return tx.wait();
      });
      this.broadcaster.send({
        type: "HALFTIME",
        matchId: this.matchId,
        homeScore: this.homeScore,
        awayScore: this.awayScore,
      });
      log("match", `halftime ${this.homeScore}-${this.awayScore}`);
      return;
    }

    if (event.type === "FULLTIME") {
      await this.txQueue.run("setFulltime", async () => {
        const tx = await this.oracle.updateMatchStatus(this.matchId, 3);
        return tx.wait();
      });
      this.broadcaster.send({
        type: "FULLTIME",
        matchId: this.matchId,
        homeScore: this.homeScore,
        awayScore: this.awayScore,
      });
      log("match", `fulltime ${this.homeScore}-${this.awayScore}`);
      return;
    }

    this.broadcaster.send({
      type: "MATCH_EVENT",
      matchId: this.matchId,
      elapsed: event.elapsed,
      half: event.half,
      eventType: event.type,
      team: event.team,
      player: event.player,
      detail: event.detail,
      homeScore: this.homeScore,
      awayScore: this.awayScore,
    });

    await this.txQueue.run(`score tick ${event.elapsed}`, async () => {
      const tx = await this.oracle.updateScore(
        this.matchId,
        this.homeScore,
        this.awayScore,
        event.elapsed,
        event.half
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
        this.matchId,
        event.elapsed,
        event.type,
        event.team || "",
        event.player || "",
        event.detail || ""
      );
      return tx.wait();
    });
    log("chain", `${event.type} recorded tx=${receipt.hash}`);
  }

  async createBetMarket(event) {
    log("market", `creating: ${event.question}`);
    const receipt = await this.txQueue.run(`create ${event.type} market`, async () => {
      const tx = await this.oracle.createMarketAndRecord(
        event.question,
        event.type,
        event.team,
        this.matchId,
        event.elapsed,
        event.betDuration,
        event.player || "",
        event.detail || ""
      );
      return tx.wait();
    });
    const parsed = parseEvent(receipt, this.oracle, "MarketCreatedViaOracle");
    const betId = parsed ? Number(parsed.args.betId) : Number(await this.betMarket.betCount?.()) - 1;

    log("chain", `market created betId=${betId} tx=${receipt.hash}`);
    this.broadcaster.send({
      type: "BET_CREATED",
      betId,
      matchId: this.matchId,
      question: event.question,
      eventType: event.type,
      team: event.team,
      player: event.player || "",
      elapsed: event.elapsed,
      duration: event.betDuration,
      txHash: receipt.hash,
      explorerUrl: txUrl(receipt.hash),
    });

    if (CONFIG.autoBet) {
      await this.placeDemoBet(betId, true, CONFIG.yesStake);
      await this.placeDemoBet(betId, false, CONFIG.noStake);
    }

    setTimeout(() => {
      this.resolveMarket(betId, event).catch((error) => {
        log("error", `resolve betId=${betId} failed: ${error.message}`);
      });
    }, (event.betDuration + 3) * 1000);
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
    } catch (error) {
      log("warn", `bet ${side} ${betId} skipped: ${error.shortMessage || error.message}`);
      return;
    }
    log("bet", `${side} ${stake} MON on betId=${betId} tx=${receipt.hash}`);
    this.broadcaster.send({
      type: "DEMO_BET_PLACED",
      betId,
      side,
      amount: stake,
      txHash: receipt.hash,
      explorerUrl: txUrl(receipt.hash),
    });
  }

  async resolveMarket(betId, event) {
    const receipt = await this.txQueue.run(`resolve ${betId}`, async () => {
      const tx = await this.oracle.resolveMarket(betId, event.outcome);
      return tx.wait();
    });
    log("chain", `resolved betId=${betId} outcome=${event.outcome ? "YES" : "NO"} tx=${receipt.hash}`);

    this.broadcaster.send({
      type: "BET_RESOLVED",
      betId,
      outcome: event.outcome,
      winningSide: event.outcome ? "YES" : "NO",
      txHash: receipt.hash,
      explorerUrl: txUrl(receipt.hash),
    });

    if (event.scoreAfterResolve) {
      this.homeScore = event.scoreAfterResolve.home;
      this.awayScore = event.scoreAfterResolve.away;
      await this.txQueue.run(`score ${this.homeScore}-${this.awayScore}`, async () => {
        const tx = await this.oracle.updateScore(this.matchId, this.homeScore, this.awayScore, event.elapsed, event.half);
        return tx.wait();
      });
      this.broadcaster.setSnapshot({
        matchId: this.matchId,
        ...MATCH,
        homeScore: this.homeScore,
        awayScore: this.awayScore,
        status: "Live",
      });
      this.broadcaster.send({
        type: "GOAL_SCORED",
        matchId: this.matchId,
        team: event.team,
        player: event.player,
        homeScore: this.homeScore,
        awayScore: this.awayScore,
      });
      log("match", `GOAL ${MATCH.homeTeam} ${this.homeScore}-${this.awayScore} ${MATCH.awayTeam}`);
    }

    if (CONFIG.autoBet) {
      setTimeout(() => this.claimDemoWinnings(betId), 4000);
    }
  }

  async claimDemoWinnings(betId) {
    try {
      const receipt = await this.txQueue.run(`claim ${betId}`, async () => {
        const tx = await this.betMarket.claimWinnings(betId);
        return tx.wait();
      });
      log("claim", `claimed betId=${betId} tx=${receipt.hash}`);
      this.broadcaster.send({
        type: "DEMO_WINNINGS_CLAIMED",
        betId,
        txHash: receipt.hash,
        explorerUrl: txUrl(receipt.hash),
      });
    } catch (error) {
      log("warn", `claim skipped for betId=${betId}: ${error.shortMessage || error.message}`);
    }
  }
}

function startOnchainMonitor(betMarket, broadcaster) {
  betMarket.on("BetPlaced", (betId, bettor, isYes, amount, totalYes, totalNo, event) => {
    broadcaster.send({
      type: "BET_PLACED_ONCHAIN",
      betId: betId.toString(),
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
      betId: betId.toString(),
      bettor,
      payout: ethers.formatEther(payout),
      txHash: event.log.transactionHash,
      explorerUrl: txUrl(event.log.transactionHash),
    });
  });

  log("monitor", "watching BetPlaced and WinningsClaimed");
}

async function main() {
  requireEnv();

  console.log("");
  console.log("FlashBet demo backend");
  console.log("---------------------");

  const provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl);
  const wallet = new ethers.Wallet(CONFIG.privateKey, provider);
  const signer = new ethers.NonceManager(wallet);
  const network = await provider.getNetwork();
  const balance = await provider.getBalance(wallet.address);

  log("net", `chainId=${network.chainId}`);
  log("wallet", wallet.address);
  log("wallet", `${ethers.formatEther(balance)} MON`);

  if (balance < ethers.parseEther("0.05")) {
    log("warn", "low balance for deploy/demo bets; fund this wallet from the Monad faucet");
  }

  const oracle = new ethers.Contract(CONFIG.oracleManagerAddress, ORACLE_ABI, signer);
  const betMarket = new ethers.Contract(CONFIG.betMarketAddress, BET_MARKET_ABI, signer);
  const broadcaster = new Broadcaster(CONFIG.wsPort);
  const txQueue = new TxQueue();

  startOnchainMonitor(betMarket, broadcaster);

  const runner = new DemoRunner({ oracle, betMarket, broadcaster, txQueue });
  await runner.start();
}

main().catch((error) => {
  console.error(`\n[FATAL] ${error.shortMessage || error.message}`);
  process.exit(1);
});
