"use client";

import Link from "next/link";
import { WalletButton } from "@/components/WalletButton";
import { FlashBetLogo } from "@/components/FlashBetLogo";
import { useFlashBetFeed } from "@/components/useFlashBetFeed";

const ACCENT = "#ff8c32";
const GREEN = "#34d27b";

function SportCard({
  emoji,
  label,
  live,
  liveLabel,
  href,
  disabled,
}: {
  emoji: string;
  label: string;
  live?: boolean;
  liveLabel?: string;
  href?: string;
  disabled?: boolean;
}) {
  const inner = (
    <div
      style={{
        padding: "24px 20px",
        borderRadius: 16,
        border: live
          ? "1px solid rgba(255,140,50,0.4)"
          : "1px solid rgba(255,255,255,0.06)",
        background: live
          ? "linear-gradient(145deg, rgba(255,140,50,0.1), rgba(255,140,50,0.03))"
          : "rgba(255,255,255,0.025)",
        cursor: disabled ? "default" : "pointer",
        transition: "all 0.18s",
        position: "relative",
        overflow: "hidden",
        minHeight: 120,
        display: "flex",
        flexDirection: "column",
        gap: 10,
      }}
    >
      {live && (
        <div
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            display: "flex",
            alignItems: "center",
            gap: 5,
            padding: "3px 9px",
            borderRadius: 999,
            background: "rgba(255,90,90,0.18)",
            border: "1px solid rgba(255,90,90,0.4)",
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#ff5a5a",
              display: "inline-block",
              animation: "pulse 1.2s ease-in-out infinite",
            }}
          />
          <span style={{ fontSize: 10, fontWeight: 800, color: "#ff5a5a", letterSpacing: "0.06em" }}>
            LIVE
          </span>
        </div>
      )}
      <div style={{ fontSize: 32 }}>{emoji}</div>
      <div style={{ fontSize: 17, fontWeight: 800, color: live ? "#fff" : "rgba(255,255,255,0.5)" }}>
        {label}
      </div>
      {live && liveLabel && (
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.55)" }}>{liveLabel}</div>
      )}
      {disabled && (
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.25)", fontWeight: 600 }}>
          Coming soon
        </div>
      )}
    </div>
  );

  if (href && !disabled) {
    return <Link href={href} style={{ textDecoration: "none" }}>{inner}</Link>;
  }
  return inner;
}

export default function LandingPage() {
  const { match, markets, status } = useFlashBetFeed();
  const openMarkets = markets.filter((m) => m.status === "open").length;
  const matchLive = match.status === "Live" || match.status === "Halftime";

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "#000",
        color: "#fff",
        fontFamily: "var(--font-inter), sans-serif",
      }}
    >
      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes glow { 0%,100%{opacity:0.6} 50%{opacity:1} }
      `}</style>

      {/* Nav */}
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 32px",
          height: 68,
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          background: "rgba(0,0,0,0.92)",
          backdropFilter: "blur(16px)",
        }}
      >
        <FlashBetLogo height={38} />
        <WalletButton />
      </nav>

      {/* Hero */}
      <section
        style={{
          maxWidth: 800,
          margin: "0 auto",
          padding: "80px 24px 60px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 16px",
            borderRadius: 999,
            background: "rgba(255,140,50,0.1)",
            border: "1px solid rgba(255,140,50,0.25)",
            marginBottom: 28,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT, letterSpacing: "0.06em" }}>
            ⚡ LIVE ON MONAD TESTNET
          </span>
        </div>

        <h1
          style={{
            fontSize: "clamp(36px, 6vw, 72px)",
            fontWeight: 900,
            lineHeight: 1.08,
            margin: "0 0 20px",
            background: "linear-gradient(135deg, #fff 40%, #ff8c32 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          Bet Live on
          <br />
          the Blockchain
        </h1>

        <p
          style={{
            fontSize: 18,
            color: "rgba(255,255,255,0.55)",
            maxWidth: 500,
            margin: "0 auto 40px",
            lineHeight: 1.6,
          }}
        >
          Real on-chain prediction markets for live sports events.
          Instant settlement. Transparent payouts. Powered by Monad.
        </p>

        <Link
          href="/football"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            padding: "16px 40px",
            borderRadius: 14,
            background: ACCENT,
            color: "#000",
            fontWeight: 800,
            fontSize: 17,
            textDecoration: "none",
            transition: "opacity 0.15s",
          }}
        >
          Start Betting →
        </Link>
      </section>

      {/* Stats bar */}
      {(matchLive || openMarkets > 0) && (
        <div
          style={{
            maxWidth: 900,
            margin: "0 auto 48px",
            padding: "0 24px",
            display: "flex",
            gap: 16,
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          {[
            { label: "Live Match", value: matchLive ? `${match.homeTeam} vs ${match.awayTeam}` : "Starting soon" },
            { label: "Score", value: `${match.homeScore} - ${match.awayScore}` },
            { label: "Open Markets", value: String(openMarkets) },
          ].map(({ label, value }) => (
            <div
              key={label}
              style={{
                padding: "12px 24px",
                borderRadius: 12,
                background: "rgba(255,140,50,0.08)",
                border: "1px solid rgba(255,140,50,0.2)",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 11, color: ACCENT, fontWeight: 700, letterSpacing: "0.06em" }}>
                {label.toUpperCase()}
              </div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#fff", marginTop: 4 }}>
                {value}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sports grid */}
      <section style={{ maxWidth: 900, margin: "0 auto", padding: "0 24px 60px" }}>
        <h2
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: "#fff",
            marginBottom: 20,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          Live Sports
          <span
            style={{
              padding: "2px 10px",
              borderRadius: 999,
              background: "rgba(255,90,90,0.15)",
              border: "1px solid rgba(255,90,90,0.3)",
              fontSize: 11,
              fontWeight: 700,
              color: "#ff5a5a",
            }}
          >
            1 LIVE
          </span>
        </h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 14,
          }}
        >
          <SportCard
            emoji="⚽"
            label="Football"
            live
            liveLabel={`Brazil vs Argentina · ${openMarkets} open market${openMarkets !== 1 ? "s" : ""}`}
            href="/football"
          />
          <SportCard emoji="🏀" label="Basketball" disabled />
          <SportCard emoji="🎾" label="Tennis" disabled />
          <SportCard emoji="🏈" label="NFL" disabled />
        </div>
      </section>

      {/* Featured match */}
      <section style={{ maxWidth: 900, margin: "0 auto", padding: "0 24px 80px" }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, color: "#fff", marginBottom: 20 }}>
          Featured Match
        </h2>

        <Link href="/football" style={{ textDecoration: "none" }}>
          <div
            style={{
              padding: 28,
              borderRadius: 20,
              border: "1px solid rgba(255,140,50,0.3)",
              background: "linear-gradient(145deg, rgba(255,140,50,0.08), rgba(255,140,50,0.02))",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 20,
              flexWrap: "wrap",
              cursor: "pointer",
              transition: "border-color 0.15s",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 36 }}>🇧🇷</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "#fff", marginTop: 6 }}>Brazil</div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    fontSize: 28,
                    fontWeight: 900,
                    color: ACCENT,
                    padding: "8px 20px",
                    borderRadius: 10,
                    background: "rgba(255,140,50,0.1)",
                    border: "1px solid rgba(255,140,50,0.2)",
                  }}
                >
                  {match.homeScore} - {match.awayScore}
                </div>
                <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 8, fontWeight: 600 }}>
                  {match.competition}
                </div>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    marginTop: 6,
                    padding: "3px 10px",
                    borderRadius: 999,
                    background: matchLive ? "rgba(52,210,123,0.12)" : "rgba(255,255,255,0.06)",
                  }}
                >
                  {matchLive && (
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        background: GREEN,
                        display: "inline-block",
                        animation: "pulse 1.2s ease-in-out infinite",
                      }}
                    />
                  )}
                  <span style={{ fontSize: 11, fontWeight: 700, color: matchLive ? GREEN : "rgba(255,255,255,0.4)" }}>
                    {match.status.toUpperCase()}
                    {matchLive && match.elapsed ? ` ${match.elapsed}'` : ""}
                  </span>
                </div>
              </div>
              <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 36 }}>🇦🇷</div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "#fff", marginTop: 6 }}>Argentina</div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-end" }}>
              {openMarkets > 0 && (
                <div
                  style={{
                    padding: "6px 14px",
                    borderRadius: 999,
                    background: "rgba(255,140,50,0.15)",
                    border: "1px solid rgba(255,140,50,0.3)",
                    fontSize: 12,
                    fontWeight: 700,
                    color: ACCENT,
                  }}
                >
                  {openMarkets} market{openMarkets !== 1 ? "s" : ""} open
                </div>
              )}
              <div
                style={{
                  padding: "12px 28px",
                  borderRadius: 12,
                  background: ACCENT,
                  color: "#000",
                  fontWeight: 800,
                  fontSize: 15,
                }}
              >
                Bet Now →
              </div>
            </div>
          </div>
        </Link>
      </section>

      {/* How it works */}
      <section
        style={{
          maxWidth: 900,
          margin: "0 auto",
          padding: "0 24px 80px",
          borderTop: "1px solid rgba(255,255,255,0.05)",
          paddingTop: 60,
        }}
      >
        <h2 style={{ fontSize: 22, fontWeight: 800, color: "#fff", marginBottom: 32, textAlign: "center" }}>
          How it works
        </h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 20 }}>
          {[
            { n: "1", title: "Connect wallet", body: "Use MetaMask with Monad testnet. Get test MON from the faucet." },
            { n: "2", title: "Watch live events", body: "Live match events create on-chain betting markets in real time." },
            { n: "3", title: "Place your bet", body: "Bet YES or NO on match events. Minimum 0.001 MON." },
            { n: "4", title: "Claim winnings", body: "If you win, claim your proportional share of the pool instantly." },
          ].map(({ n, title, body }) => (
            <div
              key={n}
              style={{
                padding: 20,
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,0.06)",
                background: "rgba(255,255,255,0.02)",
              }}
            >
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: "rgba(255,140,50,0.15)",
                  border: "1px solid rgba(255,140,50,0.3)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 15,
                  fontWeight: 900,
                  color: ACCENT,
                  marginBottom: 14,
                }}
              >
                {n}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 8 }}>{title}</div>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.45)", lineHeight: 1.5 }}>{body}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer
        style={{
          borderTop: "1px solid rgba(255,255,255,0.05)",
          padding: "24px 32px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <span style={{ fontSize: 13, color: "rgba(255,255,255,0.3)", fontWeight: 600 }}>
          FlashBet Protocol · Monad Testnet
        </span>
        <span style={{ fontSize: 13, color: "rgba(255,255,255,0.2)" }}>
          Contracts: {process.env.NEXT_PUBLIC_BET_MARKET_ADDRESS?.slice(0, 10) || "0xD30473..."}
        </span>
      </footer>
    </div>
  );
}
