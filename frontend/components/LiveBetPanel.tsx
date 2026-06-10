"use client";

export interface LiveMarket {
  id: string;
  question: string;
  yesOdds: string;
  noOdds: string;
  minute: number;
}

export function LiveBetPanel({
  market,
  placed,
  onPlace,
}: {
  market: LiveMarket | null;
  placed: "yes" | "no" | null;
  onPlace: (side: "yes" | "no") => void;
}) {
  if (!market) return null;

  return (
    <aside
      style={{
        position: "fixed",
        top: 76,
        right: 32,
        width: 340,
        maxWidth: "calc(100vw - 600px)",
        zIndex: 12,
        pointerEvents: "auto",
      }}
    >
      <div
        style={{
          borderRadius: 12,
          border: "1px solid rgba(255,255,255,0.06)",
          background: "rgba(12,12,12,0.9)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid rgba(255,255,255,0.05)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              color: "rgba(255,140,50,0.55)",
            }}
          >
            Live markets
          </span>
          <span
            style={{
              fontSize: 9,
              fontWeight: 600,
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: "rgba(255,255,255,0.3)",
              padding: "3px 8px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            Beta
          </span>
        </div>

        <div style={{ padding: "18px" }}>
            <p
              style={{
                margin: "0 0 6px",
                fontSize: 9,
                fontWeight: 600,
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                color: "rgba(255,107,24,0.55)",
              }}
            >
              AI generated · {market.minute}&apos;
            </p>
            <p
              style={{
                margin: "0 0 16px",
                fontSize: 14,
                fontWeight: 500,
                lineHeight: 1.5,
                color: "#e8e8e8",
              }}
            >
              {market.question}
            </p>

            <div style={{ display: "flex", gap: 10 }}>
              {(["yes", "no"] as const).map((side) => {
                const selected = placed === side;
                const locked = placed !== null;
                const odds = side === "yes" ? market.yesOdds : market.noOdds;

                return (
                  <button
                    key={side}
                    type="button"
                    disabled={locked && !selected}
                    onClick={() => onPlace(side)}
                    style={{
                      flex: 1,
                      padding: "12px 14px",
                      borderRadius: 8,
                      border: selected
                        ? "1px solid rgba(255,140,50,0.5)"
                        : "1px solid rgba(255,255,255,0.08)",
                      background: selected
                        ? "rgba(255,107,24,0.15)"
                        : "rgba(255,255,255,0.03)",
                      color: selected ? "#ffb380" : "#b0b0b0",
                      fontSize: 12,
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      cursor: locked && !selected ? "default" : "pointer",
                      opacity: locked && !selected ? 0.4 : 1,
                      transition: "all 0.2s",
                    }}
                  >
                    {side} · {odds}
                  </button>
                );
              })}
            </div>

            {placed && (
              <p
                style={{
                  margin: "12px 0 0",
                  fontSize: 10,
                  color: "rgba(255,179,128,0.7)",
                  textAlign: "center",
                }}
              >
                Bet placed on {placed.toUpperCase()}
              </p>
            )}
        </div>
      </div>
    </aside>
  );
}
