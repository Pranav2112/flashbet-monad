"use client";

export type LinkState =
  | "idle"
  | "thinking"
  | "speaking"
  | "detecting"
  | "generating";

const PRIORITY: Record<LinkState, number> = {
  idle: 0,
  thinking: 1,
  speaking: 2,
  detecting: 3,
  generating: 4,
};

export function linkStatePriority(state: LinkState) {
  return PRIORITY[state];
}

export function AIConnection({ state }: { state: LinkState }) {
  const active = state !== "idle" && state !== "thinking";
  const hot = state === "detecting" || state === "generating";

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: 52,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "visible",
      }}
      aria-hidden
    >
      <svg
        width="400"
        height="52"
        viewBox="0 0 400 52"
        fill="none"
        style={{ overflow: "visible" }}
      >
        <defs>
          <linearGradient id="beamGrad" x1="200" y1="0" x2="200" y2="52">
            <stop offset="0%" stopColor="rgba(255,107,24,0.7)" />
            <stop offset="100%" stopColor="rgba(255,107,24,0.05)" />
          </linearGradient>
          <linearGradient id="beamGradHot" x1="200" y1="0" x2="200" y2="52">
            <stop offset="0%" stopColor="rgba(255,140,50,0.95)" />
            <stop offset="100%" stopColor="rgba(255,107,24,0.15)" />
          </linearGradient>
        </defs>

        {[160, 200, 240].map((x, i) => (
          <line
            key={x}
            x1={x}
            y1={2}
            x2={x}
            y2={50}
            stroke={hot ? "url(#beamGradHot)" : "url(#beamGrad)"}
            strokeWidth={hot ? 1.5 : 1}
            opacity={active ? (hot ? 0.85 : 0.45) : 0.12}
            style={{
              transition: "opacity 0.4s, stroke-width 0.3s",
              animation: active
                ? `ai-beam-pulse ${hot ? "0.9s" : "1.4s"} ease-in-out infinite`
                : undefined,
              animationDelay: `${i * 0.15}s`,
            }}
          />
        ))}

        {active &&
          [0, 1, 2].map((i) => (
            <circle
              key={i}
              r={hot ? 3 : 2}
              fill={hot ? "#ff8c32" : "#ff6b18"}
              opacity={0.9}
              style={{
                animation: `flowDown ${hot ? "1.1s" : "1.6s"} linear infinite`,
                animationDelay: `${i * (hot ? 0.35 : 0.5)}s`,
              }}
            >
              <animateMotion
                dur={hot ? "1.1s" : "1.6s"}
                repeatCount="indefinite"
                begin={`${i * (hot ? 0.35 : 0.5)}s`}
                path={`M ${160 + i * 40} 4 L ${160 + i * 40} 48`}
              />
            </circle>
          ))}
      </svg>
    </div>
  );
}
