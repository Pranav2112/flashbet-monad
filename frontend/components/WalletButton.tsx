"use client";

import { useAccount, useConnect, useDisconnect, useBalance, useSwitchChain } from "wagmi";
import { monadTestnet } from "@/lib/wagmi";

const ACCENT = "#ff8c32";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function WalletButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { data: balance } = useBalance({ address, chainId: monadTestnet.id });

  const isWrongNetwork = isConnected && chainId !== monadTestnet.id;

  if (!isConnected) {
    return (
      <button
        onClick={() => connect({ connector: connectors[0] })}
        disabled={isPending}
        style={{
          padding: "9px 20px",
          borderRadius: 10,
          background: ACCENT,
          color: "#000",
          fontWeight: 700,
          fontSize: 14,
          border: "none",
          cursor: isPending ? "not-allowed" : "pointer",
          opacity: isPending ? 0.7 : 1,
          whiteSpace: "nowrap",
        }}
      >
        {isPending ? "Connecting..." : "Connect Wallet"}
      </button>
    );
  }

  if (isWrongNetwork) {
    return (
      <button
        onClick={() => switchChain({ chainId: monadTestnet.id })}
        style={{
          padding: "9px 20px",
          borderRadius: 10,
          background: "#ff5a5a",
          color: "#fff",
          fontWeight: 700,
          fontSize: 14,
          border: "none",
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        Switch to Monad
      </button>
    );
  }

  const mon = balance ? parseFloat(balance.formatted).toFixed(3) : "...";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div
        style={{
          padding: "7px 14px",
          borderRadius: 10,
          background: "rgba(255,140,50,0.12)",
          border: "1px solid rgba(255,140,50,0.3)",
          fontSize: 13,
          fontWeight: 600,
          color: ACCENT,
        }}
      >
        {mon} MON
      </div>
      <button
        onClick={() => disconnect()}
        title="Disconnect wallet"
        style={{
          padding: "7px 14px",
          borderRadius: 10,
          background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.1)",
          color: "#f2f2f2",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        {shortAddr(address!)}
      </button>
    </div>
  );
}
