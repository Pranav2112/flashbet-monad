"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { ProfileModal } from "@/components/ProfileModal";

export const SIDEBAR_WIDTH = 280;

function NavItem({
  symbol,
  label,
  onClick,
}: {
  symbol: React.ReactNode;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        margin: 0,
        padding: "10px 6px",
        border: "none",
        borderRadius: 6,
        background: "transparent",
        color: "#8a8a8a",
        fontSize: 12,
        fontWeight: 500,
        letterSpacing: "0.04em",
        cursor: "pointer",
        textAlign: "left",
        transition: "color 0.2s ease, background 0.2s ease",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color = "#e8e8e8";
        e.currentTarget.style.background = "rgba(255,255,255,0.03)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color = "#8a8a8a";
        e.currentTarget.style.background = "transparent";
      }}
    >
      <span
        style={{
          width: 18,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          color: "inherit",
          opacity: 0.85,
        }}
      >
        {symbol}
      </span>
      <span>{label}</span>
    </button>
  );
}

function LiveGamesIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <path
        d="M12 5V3M12 21v-2M5 12H3M21 12h-2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18a2 2 0 0 1 2 2v1.2H6.8A3.8 3.8 0 0 0 3 12v0"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect
        x="3"
        y="8"
        width="18"
        height="11"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <circle cx="16.5" cy="13.5" r="1.2" fill="currentColor" />
    </svg>
  );
}

function BetsIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 5h12a2 2 0 0 1 2 2v10l-3-2-3 2-3-2-3 2-3-2V7a2 2 0 0 1 2-2Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M9 9h6M9 12h4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ArrowIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 10 10"
      fill="none"
      aria-hidden
      style={{
        transform: open ? "rotate(180deg)" : "none",
        transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <path
        d="M2 1.5L7.5 5L2 8.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TaskSidebar({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const { data: session } = useSession();

  const initial =
    session?.user?.name?.[0]?.toUpperCase() ??
    session?.user?.email?.[0]?.toUpperCase() ??
    "G";
  const profileLabel = "Profile";

  return (
    <>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-label={open ? "Close task bar" : "Open task bar"}
        aria-expanded={open}
        style={{
          position: "absolute",
          left: open ? SIDEBAR_WIDTH + 8 : 8,
          top: "50%",
          transform: "translateY(-50%)",
          zIndex: 40,
          padding: 8,
          border: "none",
          background: "none",
          color: "#ff8c32",
          cursor: "pointer",
          transition: "left 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <ArrowIcon open={open} />
      </button>

      <aside
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          height: "100%",
          width: SIDEBAR_WIDTH,
          zIndex: 20,
          transform: open ? "translateX(0)" : "translateX(-100%)",
          transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
          background:
            "linear-gradient(180deg, rgba(10,10,10,0.97) 0%, rgba(0,0,0,0.98) 100%)",
          borderRight: "1px solid rgba(255,255,255,0.06)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "14px 18px",
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <NavItem symbol={<LiveGamesIcon />} label="Live games" />
          <NavItem symbol={<WalletIcon />} label="Wallet" />
          <NavItem symbol={<BetsIcon />} label="My bets" />
          <NavItem
            onClick={() => setProfileOpen(true)}
            symbol={
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.02em" }}>
                {initial}
              </span>
            }
            label={profileLabel}
          />
        </div>
      </aside>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}
