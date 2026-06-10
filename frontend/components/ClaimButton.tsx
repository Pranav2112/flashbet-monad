"use client";

import { useWriteContract, useWaitForTransactionReceipt, useAccount } from "wagmi";
import { BET_MARKET_ADDRESS, BET_MARKET_ABI } from "@/lib/contracts";
import { monadTestnet } from "@/lib/wagmi";
import { useEffect, useState } from "react";

const GREEN = "#34d27b";
const RED = "#ff5a5a";
const ACCENT = "#ff8c32";

interface Props {
  betId: number;
  expectedPayout?: string;
  onClaimed?: () => void;
}

export function ClaimButton({ betId, expectedPayout, onClaimed }: Props) {
  const { address } = useAccount();
  const [claimedTx, setClaimedTx] = useState<string | null>(null);

  const {
    writeContract,
    data: txHash,
    isPending,
    error,
    reset,
  } = useWriteContract();

  const { isLoading: isConfirming, isSuccess } =
    useWaitForTransactionReceipt({ hash: txHash });

  useEffect(() => {
    if (isSuccess && txHash) {
      setClaimedTx(txHash);
      if (onClaimed) onClaimed();
    }
  }, [isSuccess, txHash, onClaimed]);

  if (!address) return null;

  // Already claimed successfully
  if (claimedTx) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 4,
          padding: "10px 14px",
          borderRadius: 10,
          background: "rgba(52,210,123,0.12)",
          border: "1px solid rgba(52,210,123,0.3)",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 900, color: GREEN }}>
          ✅ Winnings claimed!
        </div>
        {expectedPayout && (
          <div style={{ fontSize: 13, color: "rgba(255,255,255,0.7)" }}>
            +{expectedPayout} MON sent to your wallet
          </div>
        )}
        <a
          href={`https://testnet.monadexplorer.com/tx/${claimedTx}`}
          target="_blank"
          rel="noreferrer"
          style={{ fontSize: 11, color: ACCENT, textDecoration: "none" }}
        >
          View on Monad Explorer ↗
        </a>
      </div>
    );
  }

  const errMsg = error
    ? (error as any).shortMessage || (error as any).message || "Transaction failed"
    : null;

  // Already claimed by someone else / not eligible
  const alreadyClaimed = errMsg?.includes("already claimed");
  const noStake = errMsg?.includes("no winning stake");

  if (alreadyClaimed || noStake) {
    return (
      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", fontStyle: "italic" }}>
        {alreadyClaimed ? "Already claimed" : "No winning stake"}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button
        onClick={() => {
          reset();
          writeContract({
            address: BET_MARKET_ADDRESS,
            abi: BET_MARKET_ABI,
            functionName: "claimWinnings",
            args: [BigInt(betId)],
            chainId: monadTestnet.id,
          });
        }}
        disabled={isPending || isConfirming}
        style={{
          padding: "10px 20px",
          borderRadius: 10,
          background: isPending || isConfirming ? "rgba(52,210,123,0.4)" : GREEN,
          color: "#000",
          fontWeight: 900,
          fontSize: 14,
          border: "none",
          cursor: isPending || isConfirming ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          gap: 8,
          whiteSpace: "nowrap",
        }}
      >
        {isPending
          ? "⏳ Check MetaMask..."
          : isConfirming
          ? "⛓ Confirming..."
          : `🏆 Claim ${expectedPayout ? `~${expectedPayout} MON` : "Winnings"}`}
      </button>

      {errMsg && !alreadyClaimed && !noStake && (
        <div
          style={{
            fontSize: 11,
            color: RED,
            padding: "6px 10px",
            borderRadius: 7,
            background: "rgba(255,90,90,0.08)",
            border: `1px solid ${RED}`,
          }}
        >
          {errMsg}
          <button
            onClick={reset}
            style={{
              marginLeft: 8,
              background: "none",
              border: "none",
              color: RED,
              cursor: "pointer",
              fontSize: 11,
              textDecoration: "underline",
            }}
          >
            retry
          </button>
        </div>
      )}
    </div>
  );
}
