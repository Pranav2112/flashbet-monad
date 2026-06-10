"use client";

import { useEffect, useMemo, useState } from "react";

export type ConnectionStatus = "connecting" | "open" | "closed" | "error";

export interface MatchState {
  matchId: number | null;
  homeTeam: string;
  awayTeam: string;
  competition: string;
  country: string;
  homeScore: number;
  awayScore: number;
  status: string;
  elapsed: number;
  half: number;
}

export interface MarketState {
  betId: number;
  matchId: number;
  question: string;
  eventType: string;
  team: string;
  player: string;
  elapsed: number;
  duration: number;
  closesAt: number; // ms timestamp (approx, from Date.now() + duration*1000)
  status: "open" | "resolved";
  yesAmount: number;
  noAmount: number;
  winningSide?: "YES" | "NO";
  explorerUrl?: string;
}

export interface FeedEvent {
  id: string;
  type: string;
  label: string;
  time: string;
  explorerUrl?: string;
}

const DEFAULT_MATCH: MatchState = {
  matchId: null,
  homeTeam: "Brazil",
  awayTeam: "Argentina",
  competition: "Monad NYC Demo Cup",
  country: "USA",
  homeScore: 0,
  awayScore: 0,
  status: "Waiting",
  elapsed: 0,
  half: 1,
};

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function nowLabel() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function eventLabel(message: any) {
  switch (message.type) {
    case "MATCH_REGISTERED":
      return `Match registered on-chain: ${message.homeTeam} vs ${message.awayTeam}`;
    case "MATCH_STARTED":
      return "Kickoff confirmed";
    case "MATCH_EVENT":
      return `${message.elapsed}' ${message.eventType}: ${message.team || "Match"} ${message.detail || ""}`.trim();
    case "BET_CREATED":
      return `Market #${message.betId}: ${message.question}`;
    case "DEMO_BET_PLACED":
      return `Demo ${message.side} bet placed on market #${message.betId} (${message.amount} MON)`;
    case "BET_PLACED_ONCHAIN":
      return `On-chain ${message.side} bet on market #${message.betId}`;
    case "BET_RESOLVED":
      return `Market #${message.betId} resolved ${message.winningSide}`;
    case "GOAL_SCORED":
      return `Goal: ${message.team} (${message.homeScore}-${message.awayScore})`;
    case "HALFTIME":
      return `Halftime ${message.homeScore}-${message.awayScore}`;
    case "FULLTIME":
      return `Fulltime ${message.homeScore}-${message.awayScore}`;
    case "WINNINGS_CLAIMED":
      return `Winnings claimed on market #${message.betId}`;
    case "DEMO_WINNINGS_CLAIMED":
      return `Demo winnings claimed on market #${message.betId}`;
    default:
      return message.type;
  }
}

export function useFlashBetFeed() {
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [match, setMatch] = useState<MatchState>(DEFAULT_MATCH);
  const [markets, setMarkets] = useState<MarketState[]>([]);
  const [events, setEvents] = useState<FeedEvent[]>([]);

  const wsUrl = useMemo(
    () => process.env.NEXT_PUBLIC_FLASHBET_WS_URL || "ws://localhost:3001",
    []
  );

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const pushEvent = (message: any) => {
      setEvents((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          type: message.type,
          label: eventLabel(message),
          time: nowLabel(),
          explorerUrl: message.explorerUrl,
        },
        ...prev,
      ].slice(0, 30));
    };

    const updateFromMessage = (message: any) => {
      if (message.type !== "SNAPSHOT") pushEvent(message);

      if (message.type === "SNAPSHOT" && message.data) {
        setMatch((prev) => ({ ...prev, ...message.data }));
        // Restore markets from snapshot so reconnecting clients see all markets
        if (Array.isArray(message.data.markets) && message.data.markets.length > 0) {
          setMarkets(message.data.markets.map((m: any) => ({
            betId: toNumber(m.betId),
            matchId: toNumber(m.matchId),
            question: m.question || "Live market",
            eventType: m.eventType || "EVENT",
            team: m.team || "",
            player: m.player || "",
            elapsed: toNumber(m.elapsed),
            duration: toNumber(m.duration),
            closesAt: toNumber(m.closesAt) || (Date.now() + toNumber(m.duration) * 1000),
            status: m.status || "open",
            yesAmount: toNumber(m.yesAmount),
            noAmount: toNumber(m.noAmount),
            winningSide: m.winningSide,
            explorerUrl: m.explorerUrl,
          })));
        }
        return;
      }

      if (message.type === "MATCH_RESTARTING") {
        // Don't wipe markets — keep resolved ones visible for claiming
        setMatch(DEFAULT_MATCH);
        return;
      }

      if (message.type === "MATCH_REGISTERED") {
        setMatch((prev) => ({
          ...prev,
          matchId: toNumber(message.matchId, prev.matchId ?? 0),
          homeTeam: message.homeTeam || prev.homeTeam,
          awayTeam: message.awayTeam || prev.awayTeam,
          competition: message.competition || prev.competition,
          country: message.country || prev.country,
          status: "Registered",
        }));
      }

      if (message.type === "MATCH_STARTED") {
        setMatch((prev) => ({ ...prev, status: "Live" }));
      }

      if (message.type === "MATCH_EVENT") {
        setMatch((prev) => ({
          ...prev,
          elapsed: toNumber(message.elapsed, prev.elapsed),
          half: toNumber(message.half, prev.half),
          homeScore: toNumber(message.homeScore, prev.homeScore),
          awayScore: toNumber(message.awayScore, prev.awayScore),
          status: "Live",
        }));
      }

      if (message.type === "GOAL_SCORED") {
        setMatch((prev) => ({
          ...prev,
          homeScore: toNumber(message.homeScore, prev.homeScore),
          awayScore: toNumber(message.awayScore, prev.awayScore),
          status: "Live",
        }));
      }

      if (message.type === "HALFTIME") {
        setMatch((prev) => ({
          ...prev,
          homeScore: toNumber(message.homeScore, prev.homeScore),
          awayScore: toNumber(message.awayScore, prev.awayScore),
          status: "Halftime",
        }));
      }

      if (message.type === "FULLTIME") {
        setMatch((prev) => ({
          ...prev,
          homeScore: toNumber(message.homeScore, prev.homeScore),
          awayScore: toNumber(message.awayScore, prev.awayScore),
          status: "Fulltime",
          elapsed: 90,
        }));
      }

      if (message.type === "BET_CREATED") {
        const duration = toNumber(message.duration);
        setMarkets((prev) => [
          {
            betId: toNumber(message.betId),
            matchId: toNumber(message.matchId),
            question: message.question || "Live market",
            eventType: message.eventType || "EVENT",
            team: message.team || "",
            player: message.player || "",
            elapsed: toNumber(message.elapsed),
            duration,
            closesAt: Date.now() + duration * 1000,
            status: "open",
            yesAmount: 0,
            noAmount: 0,
            explorerUrl: message.explorerUrl,
          },
          ...prev,
        ]);
      }

      if (message.type === "BET_PLACED_ONCHAIN" || message.type === "DEMO_BET_PLACED") {
        if (message.totalYes !== undefined || message.totalNo !== undefined) {
          setMarkets((prev) =>
            prev.map((market) =>
              market.betId === toNumber(message.betId)
                ? {
                    ...market,
                    yesAmount: toNumber(message.totalYes, market.yesAmount),
                    noAmount: toNumber(message.totalNo, market.noAmount),
                  }
                : market
            )
          );
        }
      }

      if (message.type === "BET_RESOLVED") {
        setMarkets((prev) =>
          prev.map((market) =>
            market.betId === toNumber(message.betId)
              ? {
                  ...market,
                  status: "resolved",
                  winningSide: message.winningSide || (message.outcome ? "YES" : "NO"),
                  explorerUrl: message.explorerUrl || market.explorerUrl,
                }
              : market
          )
        );
      }
    };

    const connect = () => {
      if (disposed) return;
      setStatus("connecting");
      socket = new WebSocket(wsUrl);

      socket.onopen = () => setStatus("open");
      socket.onclose = () => {
        setStatus("closed");
        if (!disposed) reconnectTimer = setTimeout(connect, 2000);
      };
      socket.onerror = () => setStatus("error");
      socket.onmessage = (event) => {
        try {
          updateFromMessage(JSON.parse(event.data));
        } catch {
          // Ignore malformed packets so one bad frame cannot break the UI.
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket) socket.close();
    };
  }, [wsUrl]);

  return { status, wsUrl, match, markets, events };
}
