"use client";

import { useFlashBetFeed, type ConnectionStatus, type MarketState } from "./useFlashBetFeed";

const ACCENT = "#ff8c32";
const GREEN = "#34d27b";
const RED = "#ff5a5a";

function fmt(n: number) {
  return n.toFixed(3).replace(/\.?0+$/, "");
}

function statusColor(status: ConnectionStatus) {
  if (status === "open") return GREEN;
  if (status === "connecting") return ACCENT;
  return RED;
}

function Panel({ children, flex }: { children: React.ReactNode; flex: number }) {
  return (
    <div
      style={{
        flex,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        borderRadius: 14,
        border: "1px solid rgba(255,255,255,0.07)",
        background: "linear-gradient(180deg, rgba(28,28,32,0.88), rgba(10,10,12,0.92))",
        backdropFilter: "blur(18px)",
        boxShadow: "0 24px 60px -32px rgba(0,0,0,0.9)",
        overflow: "hidden",
      }}
    >
      {children}
    </div>
  );
}

function Header({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div
      style={{
        minHeight: 44,
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
      }}
    >
      <span style={{ fontSize: 14, fontWeight: 700, color: "#f2f2f2" }}>{title}</span>
      <div style={{ marginLeft: "auto" }}>{right}</div>
    </div>
  );
}

function MarketCard({ market }: { market: MarketState }) {
  const total = market.yesAmount + market.noAmount;
  const yesPct = total > 0 ? Math.round((market.yesAmount / total) * 100) : 50;
  const noPct = total > 0 ? 100 - yesPct : 50;

  return (
    <article
      style={{
        flexShrink: 0,
        width: 270,
        display: "flex",
        flexDirection: "column",
        gap: 9,
        padding: 14,
        borderRadius: 12,
        border:
          market.status === "open"
            ? "1px solid rgba(255,140,50,0.52)"
            : "1px solid rgba(52,210,123,0.34)",
        background:
          market.status === "open"
            ? "linear-gradient(180deg, rgba(255,107,24,0.13), rgba(255,255,255,0.025))"
            : "linear-gradient(180deg, rgba(52,210,123,0.11), rgba(255,255,255,0.02))",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
        <span
          style={{
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: "0.08em",
            color: market.status === "open" ? ACCENT : GREEN,
          }}
        >
          MARKET #{market.betId}
        </span>
        <span
          style={{
            marginLeft: "auto",
            padding: "3px 8px",
            borderRadius: 999,
            fontSize: 10,
            fontWeight: 700,
            color: market.status === "open" ? ACCENT : GREEN,
            background:
              market.status === "open"
                ? "rgba(255,140,50,0.13)"
                : "rgba(52,210,123,0.12)",
          }}
        >
          {market.status === "open" ? "Open" : `Won: ${market.winningSide}`}
        </span>
      </div>

      <p style={{ margin: 0, minHeight: 44, fontSize: 14, fontWeight: 650, lineHeight: 1.35, color: "#ededed" }}>
        {market.question}
      </p>

      <p style={{ margin: 0, fontSize: 11, color: "rgba(255,255,255,0.45)" }}>
        {market.elapsed} min - {market.eventType} - {market.team}
        {market.player ? ` - ${market.player}` : ""}
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div style={{ padding: 9, borderRadius: 10, background: "rgba(52,210,123,0.08)" }}>
          <div style={{ fontSize: 10, color: "rgba(255,255,255,0.45)" }}>YES pool</div>
          <div style={{ fontSize: 15, fontWeight: 800, color: GREEN }}>{fmt(market.yesAmount)} MON</div>
          <div style={{ marginTop: 7, height: 4, borderRadius: 4, background: "rgba(255,255,255,0.08)" }}>
            <div style={{ width: `${yesPct}%`, height: "100%", borderRadius: 4, background: GREEN }} />
          </div>
        </div>
        <div style={{ padding: 9, borderRadius: 10, background: "rgba(255,90,90,0.08)" }}>
          <div style={{ fontSize: 10, color: "rgba(255,255,255,0.45)" }}>NO pool</div>
          <div style={{ fontSize: 15, fontWeight: 800, color: RED }}>{fmt(market.noAmount)} MON</div>
          <div style={{ marginTop: 7, height: 4, borderRadius: 4, background: "rgba(255,255,255,0.08)" }}>
            <div style={{ width: `${noPct}%`, height: "100%", borderRadius: 4, background: RED }} />
          </div>
        </div>
      </div>

      {market.explorerUrl && (
        <a
          href={market.explorerUrl}
          target="_blank"
          rel="noreferrer"
          style={{ fontSize: 11, color: "rgba(255,179,128,0.85)", textDecoration: "none" }}
        >
          View transaction
        </a>
      )}
    </article>
  );
}

export function BettingDeck() {
  const { status, wsUrl, match, markets, events } = useFlashBetFeed();
  const openMarkets = markets.filter((m) => m.status === "open").length;

  return (
    <section
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        gap: 12,
        padding: "0 20px 16px",
        pointerEvents: "auto",
        boxSizing: "border-box",
        minHeight: 0,
      }}
    >
      <Panel flex={1.25}>
        <Header
          title="Live Match"
          right={
            <span style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, color: statusColor(status) }}>
              <span style={{ width: 8, height: 8, borderRadius: 8, background: statusColor(status) }} />
              {status.toUpperCase()}
            </span>
          }
        />
        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.45)" }}>{match.competition}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr", alignItems: "center", gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 22, fontWeight: 850, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {match.homeTeam}
              </div>
            </div>
            <div
              style={{
                minWidth: 104,
                padding: "8px 14px",
                borderRadius: 12,
                textAlign: "center",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.08)",
                fontSize: 26,
                fontWeight: 900,
                color: ACCENT,
              }}
            >
              {match.homeScore} - {match.awayScore}
            </div>
            <div style={{ minWidth: 0, textAlign: "right" }}>
              <div style={{ fontSize: 22, fontWeight: 850, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {match.awayTeam}
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {[
              ["Status", match.status],
              ["Minute", match.status === "Waiting" ? "--" : `${match.elapsed || 0} min`],
              ["Markets", String(openMarkets)],
            ].map(([label, value]) => (
              <div key={label} style={{ padding: 10, borderRadius: 10, background: "rgba(255,255,255,0.035)" }}>
                <div style={{ fontSize: 10, color: "rgba(255,255,255,0.42)" }}>{label}</div>
                <div style={{ marginTop: 3, fontSize: 14, fontWeight: 750, color: "#f6f6f6" }}>{value}</div>
              </div>
            ))}
          </div>

          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", wordBreak: "break-all" }}>
            Feed: {wsUrl}
          </div>
        </div>
      </Panel>

      <Panel flex={2}>
        <Header title="On-Chain Markets" right={<span style={{ fontSize: 12, color: ACCENT }}>{markets.length} total</span>} />
        <div style={{ display: "flex", gap: 10, padding: 12, overflowX: "auto", overflowY: "hidden" }}>
          {markets.length > 0 ? (
            markets.map((market) => <MarketCard key={market.betId} market={market} />)
          ) : (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.34)", fontSize: 13 }}>
              Start the backend demo to stream live markets.
            </div>
          )}
        </div>
      </Panel>

      <Panel flex={1.2}>
        <Header title="Event Feed" />
        <div style={{ overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
          {events.length > 0 ? (
            events.map((event) => (
              <a
                key={event.id}
                href={event.explorerUrl || undefined}
                target={event.explorerUrl ? "_blank" : undefined}
                rel="noreferrer"
                style={{
                  display: "block",
                  padding: "9px 10px",
                  borderRadius: 10,
                  border: "1px solid rgba(255,255,255,0.06)",
                  background: "rgba(255,255,255,0.025)",
                  textDecoration: "none",
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 10, color: ACCENT, fontWeight: 800 }}>{event.type}</span>
                  <span style={{ marginLeft: "auto", fontSize: 10, color: "rgba(255,255,255,0.35)" }}>{event.time}</span>
                </div>
                <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.35, color: "rgba(255,255,255,0.74)" }}>
                  {event.label}
                </div>
              </a>
            ))
          ) : (
            <div style={{ color: "rgba(255,255,255,0.34)", fontSize: 13, padding: 12 }}>
              Waiting for backend events.
            </div>
          )}
        </div>
      </Panel>
    </section>
  );
}
