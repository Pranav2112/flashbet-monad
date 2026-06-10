"use client";

const MATCH = {
  competition: "Ligue 1",
  home: "Monaco",
  away: "Lyon",
  homeScore: 1,
  awayScore: 1,
  minute: 90,
};

const PANEL_WIDTH = 546;

export function LiveMatches() {
  const featured = MATCH;

  return (
    <div
      style={{
        width: PANEL_WIDTH,
        maxWidth: "calc(100vw - 48px)",
      }}
    >
      <div
        style={{
          position: "relative",
          borderRadius: 16,
          overflow: "hidden",
          border: "1px solid rgba(255,255,255,0.08)",
          background:
            "linear-gradient(180deg, rgba(18,18,20,0.9), rgba(8,8,9,0.95))",
          boxShadow: "0 22px 60px -24px rgba(0,0,0,0.85)",
        }}
      >
        <div
          style={{
            position: "relative",
            aspectRatio: "16 / 10.8",
            background:
              "radial-gradient(circle at 50% 38%, #1f7a3a 0%, #155f2c 45%, #0e4420 100%)",
            overflow: "hidden",
          }}
        >
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              background:
                "repeating-linear-gradient(90deg, transparent 0 38px, rgba(255,255,255,0.04) 38px 76px)",
            }}
          />
          <div
            aria-hidden
            style={{
              position: "absolute",
              top: "18%",
              bottom: "18%",
              left: "50%",
              width: 1,
              background: "rgba(255,255,255,0.25)",
            }}
          />
          <div
            aria-hidden
            style={{
              position: "absolute",
              top: "50%",
              left: "50%",
              width: 60,
              height: 60,
              transform: "translate(-50%, -50%)",
              borderRadius: "50%",
              border: "1px solid rgba(255,255,255,0.22)",
            }}
          />
          <div
            aria-hidden
            style={{
              position: "absolute",
              top: "28%",
              bottom: "28%",
              left: 0,
              width: "14%",
              borderRight: "1px solid rgba(255,255,255,0.2)",
              borderTop: "1px solid rgba(255,255,255,0.2)",
              borderBottom: "1px solid rgba(255,255,255,0.2)",
            }}
          />
          <div
            aria-hidden
            style={{
              position: "absolute",
              top: "28%",
              bottom: "28%",
              right: 0,
              width: "14%",
              borderLeft: "1px solid rgba(255,255,255,0.2)",
              borderTop: "1px solid rgba(255,255,255,0.2)",
              borderBottom: "1px solid rgba(255,255,255,0.2)",
            }}
          />

          <div
            style={{
              position: "absolute",
              top: 10,
              left: 10,
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "3px 8px",
              borderRadius: 6,
              background: "rgba(0,0,0,0.55)",
              backdropFilter: "blur(4px)",
            }}
          >
            <span
              className="animate-pulse"
              style={{
                width: 5,
                height: 5,
                borderRadius: "50%",
                background: "#ff3b3b",
              }}
            />
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                letterSpacing: "0.14em",
                color: "#fff",
              }}
            >
              LIVE
            </span>
          </div>

          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              padding: "14px 14px 12px",
              background:
                "linear-gradient(180deg, transparent, rgba(0,0,0,0.78))",
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span
              style={{
                flex: 1,
                fontSize: 13,
                fontWeight: 600,
                color: "#fff",
                textAlign: "right",
              }}
            >
              {featured.home}
            </span>
            <span
              style={{
                fontSize: 18,
                fontWeight: 800,
                color: "#fff",
                fontVariantNumeric: "tabular-nums",
                textShadow: "0 2px 6px rgba(0,0,0,0.6)",
              }}
            >
              {featured.homeScore} : {featured.awayScore}
            </span>
            <span
              style={{
                flex: 1,
                fontSize: 13,
                fontWeight: 600,
                color: "#fff",
              }}
            >
              {featured.away}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
