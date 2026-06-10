"use client";

import { useState, useEffect } from "react";
import {
  useAccount,
  useConnect,
  useWriteContract,
  useWaitForTransactionReceipt,
  useBalance,
  useSwitchChain,
} from "wagmi";
import { parseEther, formatEther } from "viem";
import { BET_MARKET_ADDRESS, BET_MARKET_ABI } from "@/lib/contracts";
import { monadTestnet } from "@/lib/wagmi";
import type { MarketState } from "./useFlashBetFeed";

const ACCENT = "#ff8c32";
const GREEN = "#34d27b";
const RED = "#ff5a5a";
const FEE_BPS = 200; // 2%

interface MyBet {
  betId: number;
  side: "YES" | "NO";
  amount: string;
  txHash: string;
  claimed: boolean;
  won?: boolean;          // set when market resolves
  winningSide?: string;   // set when market resolves
  resolvedAt?: number;    // timestamp
}

function getMyBets(): MyBet[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem("flashbet_bets") || "[]");
  } catch {
    return [];
  }
}

function saveMyBet(bet: MyBet) {
  const bets = getMyBets();
  const idx = bets.findIndex((b) => b.betId === bet.betId);
  if (idx >= 0) bets[idx] = bet;
  else bets.push(bet);
  localStorage.setItem("flashbet_bets", JSON.stringify(bets));
}

function computeEstimatedPayout(
  yesPool: number,
  noPool: number,
  isYes: boolean,
  stakeEth: number
): number {
  const stake = stakeEth;
  const myNewPool = isYes ? yesPool + stake : noPool + stake;
  const otherPool = isYes ? noPool : yesPool;
  const total = myNewPool + otherPool;
  const fee = (total * FEE_BPS) / 10000;
  const net = total - fee;
  if (myNewPool === 0) return 0;
  return (stake / myNewPool) * net;
}

interface Props {
  market: MarketState;
  onClose: () => void;
}

export function BetModal({ market, onClose }: Props) {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { switchChain } = useSwitchChain();
  const { data: balance } = useBalance({ address, chainId: monadTestnet.id });

  const [side, setSide] = useState<"YES" | "NO" | null>(null);
  const [amount, setAmount] = useState("0.01");
  const [step, setStep] = useState<"pick" | "confirm" | "done">("pick");

  const isWrongNetwork = isConnected && chainId !== monadTestnet.id;
  const amountNum = parseFloat(amount) || 0;
  const balNum = balance ? parseFloat(formatEther(balance.value)) : 0;
  const amountErr =
    amountNum < 0.001
      ? "Minimum 0.001 MON"
      : amountNum > balNum
      ? "Insufficient balance"
      : null;

  const estimated = side
    ? computeEstimatedPayout(market.yesAmount, market.noAmount, side === "YES", amountNum)
    : 0;

  const {
    writeContract,
    data: txHash,
    isPending: txPending,
    error: txError,
    reset: resetTx,
  } = useWriteContract();

  const { isLoading: isConfirming, isSuccess: isConfirmed } =
    useWaitForTransactionReceipt({ hash: txHash });

  useEffect(() => {
    if (isConfirmed && txHash && side) {
      saveMyBet({
        betId: market.betId,
        side,
        amount,
        txHash,
        claimed: false,
      });
      setStep("done");
    }
  }, [isConfirmed, txHash, side, amount, market.betId]);

  function placeBet() {
    if (!side || amountErr) return;
    writeContract({
      address: BET_MARKET_ADDRESS,
      abi: BET_MARKET_ABI,
      functionName: "placeBet",
      args: [BigInt(market.betId), side === "YES"],
      value: parseEther(amount),
      chainId: monadTestnet.id,
    });
  }

  const isClosed = market.status !== "open";

  return (
    <div
      role="dialog"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.85)",
        backdropFilter: "blur(6px)",
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          width: "min(480px, 94vw)",
          background: "linear-gradient(180deg, #1a1a1f, #111114)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 20,
          padding: 28,
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 16, fontWeight: 800, color: "#fff" }}>Place Bet</span>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", fontSize: 22, cursor: "pointer", lineHeight: 1 }}
          >
            ×
          </button>
        </div>

        {/* Market question */}
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            background: "rgba(255,140,50,0.08)",
            border: "1px solid rgba(255,140,50,0.2)",
          }}
        >
          <div style={{ fontSize: 11, color: ACCENT, fontWeight: 700, marginBottom: 6 }}>
            MARKET #{market.betId} · {market.elapsed} min · {market.eventType}
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#f2f2f2", lineHeight: 1.4 }}>
            {market.question}
          </div>
        </div>

        {isClosed ? (
          <div style={{ textAlign: "center", padding: 24, color: "rgba(255,255,255,0.5)", fontSize: 15 }}>
            This market is closed.
          </div>
        ) : step === "done" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "center", padding: "12px 0" }}>
            <div style={{ fontSize: 40 }}>✅</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: GREEN }}>Bet Placed!</div>
            <div style={{ fontSize: 13, color: "rgba(255,255,255,0.6)", textAlign: "center" }}>
              You bet {amount} MON on {side} for Market #{market.betId}
            </div>
            {txHash && (
              <a
                href={`https://testnet.monadexplorer.com/tx/${txHash}`}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 12, color: ACCENT }}
              >
                View on Monad Explorer ↗
              </a>
            )}
            <button
              onClick={onClose}
              style={{
                marginTop: 8,
                padding: "10px 28px",
                borderRadius: 10,
                background: ACCENT,
                color: "#000",
                fontWeight: 700,
                fontSize: 14,
                border: "none",
                cursor: "pointer",
              }}
            >
              Done
            </button>
          </div>
        ) : !isConnected ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center", padding: "8px 0" }}>
            <div style={{ fontSize: 14, color: "rgba(255,255,255,0.6)" }}>Connect your wallet to bet</div>
            <button
              onClick={() => connect({ connector: connectors[0] })}
              style={{
                padding: "12px 28px",
                borderRadius: 10,
                background: ACCENT,
                color: "#000",
                fontWeight: 700,
                fontSize: 15,
                border: "none",
                cursor: "pointer",
              }}
            >
              Connect MetaMask
            </button>
          </div>
        ) : isWrongNetwork ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center", padding: "8px 0" }}>
            <div style={{ fontSize: 14, color: "rgba(255,255,255,0.6)" }}>Switch to Monad Testnet to bet</div>
            <button
              onClick={() => switchChain({ chainId: monadTestnet.id })}
              style={{
                padding: "12px 28px",
                borderRadius: 10,
                background: RED,
                color: "#fff",
                fontWeight: 700,
                fontSize: 15,
                border: "none",
                cursor: "pointer",
              }}
            >
              Switch Network
            </button>
          </div>
        ) : (
          <>
            {/* YES / NO selector */}
            <div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 10, fontWeight: 600 }}>YOUR PREDICTION</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                {(["YES", "NO"] as const).map((s) => {
                  const pool = s === "YES" ? market.yesAmount : market.noAmount;
                  const total = market.yesAmount + market.noAmount;
                  const pct = total > 0 ? Math.round((pool / total) * 100) : 50;
                  const color = s === "YES" ? GREEN : RED;
                  const selected = side === s;
                  return (
                    <button
                      key={s}
                      onClick={() => { setSide(s); resetTx(); }}
                      style={{
                        padding: "14px 10px",
                        borderRadius: 12,
                        border: selected ? `2px solid ${color}` : "2px solid rgba(255,255,255,0.08)",
                        background: selected ? `rgba(${s === "YES" ? "52,210,123" : "255,90,90"},0.15)` : "rgba(255,255,255,0.03)",
                        cursor: "pointer",
                        transition: "all 0.15s",
                      }}
                    >
                      <div style={{ fontSize: 18, fontWeight: 900, color }}>{s}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginTop: 4 }}>
                        {pool.toFixed(3)} MON ({pct}%)
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Amount input */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", fontWeight: 600 }}>AMOUNT (MON)</span>
                <span style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>Balance: {balNum.toFixed(4)} MON</span>
              </div>
              <div style={{ position: "relative" }}>
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => { setAmount(e.target.value); resetTx(); }}
                  min="0.001"
                  step="0.001"
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    borderRadius: 10,
                    background: "rgba(255,255,255,0.05)",
                    border: amountErr ? `1px solid ${RED}` : "1px solid rgba(255,255,255,0.1)",
                    color: "#fff",
                    fontSize: 16,
                    fontWeight: 700,
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>
              {amountErr && (
                <div style={{ marginTop: 6, fontSize: 12, color: RED }}>{amountErr}</div>
              )}
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                {["0.01", "0.05", "0.1", "0.5"].map((v) => (
                  <button
                    key={v}
                    onClick={() => { setAmount(v); resetTx(); }}
                    style={{
                      flex: 1,
                      padding: "6px 0",
                      borderRadius: 7,
                      background: amount === v ? "rgba(255,140,50,0.2)" : "rgba(255,255,255,0.04)",
                      border: amount === v ? `1px solid ${ACCENT}` : "1px solid rgba(255,255,255,0.06)",
                      color: amount === v ? ACCENT : "rgba(255,255,255,0.5)",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {/* Payout estimate */}
            {side && amountNum >= 0.001 && !amountErr && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: 13, color: "rgba(255,255,255,0.5)" }}>Est. payout if {side} wins</span>
                <span style={{ fontSize: 15, fontWeight: 800, color: GREEN }}>
                  {estimated.toFixed(4)} MON
                </span>
              </div>
            )}

            {/* TX error */}
            {txError && (
              <div style={{ padding: 10, borderRadius: 8, background: "rgba(255,90,90,0.1)", border: `1px solid ${RED}`, fontSize: 12, color: RED }}>
                {(txError as any).shortMessage || txError.message}
              </div>
            )}

            {/* Submit */}
            <button
              onClick={placeBet}
              disabled={!side || !!amountErr || txPending || isConfirming}
              style={{
                padding: "14px",
                borderRadius: 12,
                background: !side || !!amountErr ? "rgba(255,255,255,0.08)" : ACCENT,
                color: !side || !!amountErr ? "rgba(255,255,255,0.3)" : "#000",
                fontWeight: 800,
                fontSize: 16,
                border: "none",
                cursor: !side || !!amountErr || txPending || isConfirming ? "not-allowed" : "pointer",
                transition: "all 0.15s",
              }}
            >
              {txPending
                ? "Check MetaMask..."
                : isConfirming
                ? "Confirming on-chain..."
                : side
                ? `Bet ${amount} MON on ${side}`
                : "Choose YES or NO"}
            </button>

            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", textAlign: "center" }}>
              2% platform fee · Parimutuel · Monad Testnet
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// Export helper to read bets from localStorage
export { getMyBets, saveMyBet, type MyBet };
