"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AICommentator } from "@/components/AICommentator";
import { LiveMatches } from "@/components/LiveMatches";
import type { LiveMarket } from "@/components/LiveBetPanel";
import {
  linkStatePriority,
  type LinkState,
} from "@/components/AIConnection";

const BRIGHTNESS = 1.2;

const ORANGE = ["#ff812f", "#ff9940", "#ffa84d", "#ff7020", "#ff8b2e", "#ffb35a"];
const BLACK = ["#1e1e1e", "#242424", "#2a2a2a", "#303030", "#383838", "#404040"];

const STATE_DURATION: Partial<Record<LinkState, number>> = {
  thinking: 9000,
  speaking: 2600,
  detecting: 3800,
  generating: 4800,
};

interface Particle {
  nx: number;
  ny: number;
  nz: number;
  lon: number;
  lat: number;
  size: number;
  aspect: number;
  shade: number;
}

function seeded(i: number, salt: number) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function createParticles(count: number): Particle[] {
  const particles: Particle[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const lon = golden * i;

    particles.push({
      nx: Math.cos(lon) * r,
      ny: y,
      nz: Math.sin(lon) * r,
      lon,
      lat: Math.asin(Math.max(-1, Math.min(1, y))),
      size: 0.35 + seeded(i, 3) * seeded(i, 4) * 1.1,
      aspect: 0.65 + seeded(i, 5) * 0.7,
      shade: seeded(i, 6),
    });
  }

  return particles;
}

function rotateY(x: number, y: number, z: number, angle: number) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: x * cos + z * sin,
    y,
    z: -x * sin + z * cos,
  };
}

function rotateX(x: number, y: number, z: number, angle: number) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x,
    y: y * cos - z * sin,
    z: y * sin + z * cos,
  };
}

function waveField(lon: number, lat: number, t: number, amp: number) {
  const a = Math.sin(lon * 4 - t * 1.5 + lat * 2);
  const b = Math.sin(lat * 5 + t * 1.1 - lon * 1.5);
  const c = Math.cos(lon * 2.5 + t * 0.85 + lat * 3);
  return ((a + b + c) / 3) * amp;
}

function orangeFlow(lon: number, lat: number, t: number, speed: number) {
  const band1 = (Math.sin(lon * 3.5 - t * speed) + 1) * 0.5;
  const band2 = (Math.sin(lat * 4 + t * speed * 0.7 - lon * 2) + 1) * 0.5;
  const band3 = (Math.sin(lon * 2 - lat * 3 + t * speed * 0.5) + 1) * 0.5;
  return band1 * 0.45 + band2 * 0.35 + band3 * 0.2;
}

function modeStyle(mode: LinkState) {
  switch (mode) {
    case "thinking":
      return { spin: 0.16, ripple: 0.07, flowSpeed: 1.2, orangeBoost: 0.06, threshold: 0.46 };
    case "speaking":
      return { spin: 0.28, ripple: 0.12, flowSpeed: 1.9, orangeBoost: 0.22, threshold: 0.36 };
    case "detecting":
      return { spin: 0.36, ripple: 0.15, flowSpeed: 2.3, orangeBoost: 0.45, threshold: 0.24 };
    case "generating":
      return { spin: 0.2, ripple: 0.09, flowSpeed: 1.5, orangeBoost: 0.35, threshold: 0.3 };
    default:
      return { spin: 0.18, ripple: 0.08, flowSpeed: 1.4, orangeBoost: 0.08, threshold: 0.44 };
  }
}

export const CANVAS_SIZE = 500;

export function Globe({
  onMarketOpen,
}: {
  onMarketOpen?: (market: LiveMarket) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<number>(0);
  const brainRef = useRef<LinkState>("thinking");
  const [linkState, setLinkState] = useState<LinkState>("thinking");
  const linkTimerRef = useRef<number | null>(null);
  const linkPriorityRef = useRef(1);

  const handleLinkState = useCallback((state: LinkState) => {
    const priority = linkStatePriority(state);

    if (state !== "idle" && priority < linkPriorityRef.current) return;

    if (linkTimerRef.current) clearTimeout(linkTimerRef.current);

    if (state === "idle") {
      linkPriorityRef.current = 1;
      brainRef.current = "thinking";
      setLinkState("thinking");
      return;
    }

    linkPriorityRef.current = priority;
    brainRef.current = state;
    setLinkState(state);

    const duration = STATE_DURATION[state];
    if (duration) {
      linkTimerRef.current = window.setTimeout(() => {
        linkPriorityRef.current = 1;
        brainRef.current = "thinking";
        setLinkState("thinking");
      }, duration);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (linkTimerRef.current) clearTimeout(linkTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = createParticles(2800);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = CANVAS_SIZE * dpr;
    canvas.height = CANVAS_SIZE * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const style = { ...modeStyle(brainRef.current) };
    let spinAngle = 0;
    let lastT = performance.now() * 0.001;

    const draw = (time: number) => {
      const t = time * 0.001;
      const dt = Math.min(0.05, Math.max(0, t - lastT));
      lastT = t;

      const target = modeStyle(brainRef.current);
      const k = 1 - Math.pow(0.02, dt);
      style.spin += (target.spin - style.spin) * k;
      style.ripple += (target.ripple - style.ripple) * k;
      style.flowSpeed += (target.flowSpeed - style.flowSpeed) * k;
      style.orangeBoost += (target.orangeBoost - style.orangeBoost) * k;
      style.threshold += (target.threshold - style.threshold) * k;

      const cx = CANVAS_SIZE / 2;
      const cy = CANVAS_SIZE / 2;
      const scale = CANVAS_SIZE * 0.36;

      spinAngle += dt * style.spin;
      const floatX = Math.sin(t * 0.45) * 6;
      const floatY = Math.cos(t * 0.32) * 8;
      const spinY = spinAngle;
      const tiltX = Math.sin(t * 0.18) * 0.12 + 0.15;

      ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      const projected = particles
        .map((p) => {
          const ripple = waveField(p.lon, p.lat, t, style.ripple / 0.09);
          const radius = 1 + ripple * style.ripple;
          const jitter = (p.shade - 0.5) * 0.03;

          const px = (p.nx + jitter) * radius;
          const py = (p.ny + jitter * 0.5) * radius;
          const pz = (p.nz + jitter) * radius;
          const spun = rotateY(px, py, pz, spinY);
          const { x, y, z } = rotateX(spun.x, spun.y, spun.z, tiltX);

          const flow = orangeFlow(p.lon, p.lat, t, style.flowSpeed);
          const crest = (ripple + 1) * 0.5;
          const orangeMix = Math.min(
            1,
            Math.pow(flow * 0.65 + crest * 0.55 + style.orangeBoost, 1.1)
          );

          return {
            sx: cx + floatX + x * scale,
            sy: cy + floatY + y * scale,
            depth: z,
            size: p.size,
            aspect: p.aspect,
            orangeMix,
          };
        })
        .sort((a, b) => a.depth - b.depth);

      for (const p of projected) {
        const depthFactor = (p.depth + 1) / 2;
        const alpha = Math.min(1, (0.2 + depthFactor * 0.6) * BRIGHTNESS);
        const size = p.size * (0.55 + depthFactor * 0.45);

        const useOrange = p.orangeMix > style.threshold;
        const palette = useOrange ? ORANGE : BLACK;
        const idx = Math.floor(p.orangeMix * (palette.length - 1));
        const color = palette[Math.min(palette.length - 1, idx)];

        ctx.globalAlpha = Math.min(
          1,
          alpha * (useOrange ? 0.85 + p.orangeMix * 0.15 : 1)
        );
        ctx.fillStyle = color;
        ctx.fillRect(p.sx - size * 0.5, p.sy - size * 0.5, size, size * p.aspect);
      }

      ctx.globalAlpha = 1;
      frameRef.current = requestAnimationFrame(draw);
    };

    frameRef.current = requestAnimationFrame(draw);

    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  const hot = linkState === "detecting" || linkState === "generating";
  const active = linkState !== "idle" && linkState !== "thinking";

  const glowFilter = hot
    ? "drop-shadow(0 0 28px rgba(255,107,24,0.45))"
    : active
      ? "drop-shadow(0 0 16px rgba(255,107,24,0.18))"
      : "none";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 48,
          flexWrap: "wrap",
          maxWidth: "100%",
          padding: "0 24px",
        }}
      >
      <div
        style={{
          position: "relative",
          width: CANVAS_SIZE,
          height: CANVAS_SIZE,
          flexShrink: 0,
          maxWidth: "calc(100vw - 48px)",
          transform: "translateX(-150px)",
        }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          style={{
            width: CANVAS_SIZE,
            height: CANVAS_SIZE,
            display: "block",
            transition: "filter 0.35s",
            filter: glowFilter,
          }}
          aria-hidden
        />

        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div style={{ pointerEvents: "auto" }}>
            <AICommentator
              onLinkState={handleLinkState}
              onMarketOpen={onMarketOpen}
            />
          </div>
        </div>
      </div>

        <div style={{ pointerEvents: "auto", flexShrink: 0 }}>
          <LiveMatches />
        </div>
      </div>
    </div>
  );
}
