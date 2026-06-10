"use client";

import { useEffect, useRef, useState } from "react";
import { useCommentatorVoice } from "@/components/useCommentatorVoice";
import type { LinkState } from "@/components/AIConnection";
import type { LiveMarket } from "@/components/LiveBetPanel";

type Intensity = "calm" | "build" | "hot";

interface Message {
  id: string;
  text: string;
  section?: string;
  intensity?: Intensity;
  detection?: boolean;
  bridge?: boolean;
  market?: Omit<LiveMarket, "id" | "minute">;
}

const MATCH = {
  home: "Monaco",
  away: "Lyon",
  homeScore: 1,
  awayScore: 1,
  startMinute: 58,
};

const SEQUENCES: {
  section: string;
  lines: {
    text: string;
    intensity?: Intensity;
    detection?: boolean;
    bridge?: boolean;
    market?: Omit<LiveMarket, "id" | "minute">;
  }[];
}[] = [
  {
    section: "Midfield",
    lines: [
      {
        intensity: "calm",
        text: "Monaco moving it well through the middle. Lyon sitting tight, compact, hard to break down.",
      },
      {
        intensity: "build",
        text: "Oh, switch of play! Space on the right. Defender scrambling back now.",
      },
      {
        intensity: "hot",
        text: "Cross coming in! The whole stadium is on its feet!",
      },
    ],
  },
  {
    section: "The box",
    lines: [
      {
        intensity: "build",
        text: "Whipped in at pace! Near-post run, flicked on!",
      },
      {
        intensity: "hot",
        text: "Scramble in the box! Bodies flying! Somehow still level!",
      },
      {
        intensity: "build",
        bridge: true,
        text: "Oh — hang on. Almost an event for a bet here. What a situation!",
      },
      {
        intensity: "hot",
        detection: true,
        text: "I'm seeing it now — goal moment building, momentum surging in the next five minutes!",
        market: {
          question: "Goal in the next 5 minutes?",
          yesOdds: "2.10",
          noOdds: "1.72",
        },
      },
    ],
  },
  {
    section: "Defence",
    lines: [
      {
        intensity: "calm",
        text: "Lyon deep, two solid lines. Monaco probing, looking for that opening.",
      },
      {
        intensity: "build",
        text: "Through ball! Striker spins his man — he's in! One on one!",
      },
      {
        intensity: "hot",
        text: "SAVED! Low to the left! What a stop from the keeper!",
      },
    ],
  },
  {
    section: "Set piece",
    lines: [
      {
        intensity: "calm",
        text: "Free kick, twenty-five yards out. Wall lining up.",
      },
      {
        intensity: "build",
        text: "He measures it. Steps back. You could hear a pin drop in here.",
      },
      {
        intensity: "build",
        bridge: true,
        text: "This is tightening up — feels like a bet moment any second now.",
      },
      {
        intensity: "hot",
        detection: true,
        text: "Set-piece moment flagged — strike on target coming before the whistle!",
        market: {
          question: "Shot on target before the whistle?",
          yesOdds: "1.95",
          noOdds: "1.85",
        },
      },
      {
        intensity: "hot",
        text: "STRUCK! Curl on it — OFF THE BAR! Monaco survive!",
      },
    ],
  },
  {
    section: "Counter",
    lines: [
      {
        intensity: "build",
        text: "Turnover! Lyon break with numbers!",
      },
      {
        intensity: "hot",
        text: "Three on two! Shot across goal — INCHES WIDE!",
      },
    ],
  },
  {
    section: "Referee",
    lines: [
      {
        intensity: "build",
        text: "Heavy challenge! Play on… no, whistle's gone.",
      },
      {
        intensity: "hot",
        text: "YELLOW CARD! Tempers flaring in the middle third!",
      },
      {
        intensity: "build",
        bridge: true,
        text: "Oh wow — tension rising. Almost another bet trigger in this phase of play.",
      },
      {
        intensity: "hot",
        detection: true,
        text: "Contact rising fast — another foul shaping up, I'm tracking it live.",
        market: {
          question: "Another foul in the next 3 minutes?",
          yesOdds: "2.40",
          noOdds: "1.55",
        },
      },
    ],
  },
];

let sequenceIndex = 0;

const PANEL_WIDTH = 320;

export function AICommentator({
  onLinkState,
  onMarketOpen,
}: {
  onLinkState?: (state: LinkState) => void;
  onMarketOpen?: (market: LiveMarket) => void;
}) {
  const [minute, setMinute] = useState(MATCH.startMinute);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      section: "On air",
      intensity: "calm",
      text: "Monaco one, Lyon one! You're live with me — every touch, every moment, right here.",
    },
  ]);
  const [onAir, setOnAir] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [activeLineId, setActiveLineId] = useState<string | null>(null);
  const burstTimers = useRef<number[]>([]);
  const { speak, stop, unlock, speaking, ready } = useCommentatorVoice(voiceOn);
  const welcomedRef = useRef(false);
  const voiceUnlockedRef = useRef(false);

  useEffect(() => {
    if (!ready || !voiceOn || welcomedRef.current) return;
    welcomedRef.current = true;
    const welcome = messages[0];
    setActiveLineId(welcome.id);
    speak(welcome.text, welcome.id, welcome.intensity);
    setOnAir(true);
    onLinkState?.("speaking");
    window.setTimeout(() => setOnAir(false), 2000);
  }, [ready, voiceOn, speak, messages, onLinkState]);

  useEffect(() => {
    const signal = (state: LinkState) => onLinkState?.(state);

    const pushLine = (line: Omit<Message, "id">) => {
      const id = crypto.randomUUID();
      setMessages((prev) => [...prev, { ...line, id }]);
      setOnAir(true);
      setActiveLineId(id);

      if (line.detection) {
        signal("detecting");
        const genTimer = window.setTimeout(() => {
          signal("generating");
          if (line.market) {
            onMarketOpen?.({
              id: crypto.randomUUID(),
              minute,
              ...line.market,
            });
          }
        }, 1500);
        burstTimers.current.push(genTimer);
      } else {
        signal("speaking");
      }

      speak(line.text, id, line.intensity);
      window.setTimeout(() => setOnAir(false), 1800);
      window.setTimeout(() => {
        setActiveLineId((current) => (current === id ? null : current));
      }, 4000);
    };

    const playSequence = () => {
      const seq = SEQUENCES[sequenceIndex % SEQUENCES.length];
      sequenceIndex += 1;

      signal("thinking");

      seq.lines.forEach((line, i) => {
        const timer = window.setTimeout(() => {
          pushLine({
            text: line.text,
            section: i === 0 ? seq.section : line.detection ? "AI detection" : line.bridge ? "Almost a bet" : undefined,
            intensity: line.intensity,
            detection: line.detection,
            bridge: line.bridge,
            ...(line.market ? { market: line.market } : {}),
          });
        }, i * 1600);
        burstTimers.current.push(timer);
      });

      const afterSeq = window.setTimeout(
        () => signal("thinking"),
        seq.lines.length * 1600 + 800
      );
      burstTimers.current.push(afterSeq);

      setMinute((m) => Math.min(m + 1, 90));
    };

    playSequence();
    const interval = setInterval(playSequence, 13000);

    return () => {
      clearInterval(interval);
      burstTimers.current.forEach(clearTimeout);
      burstTimers.current = [];
      stop();
    };
  }, [speak, stop, onLinkState, onMarketOpen, minute]);

  const live = onAir || speaking;
  const current =
    messages.find((m) => m.id === activeLineId) ?? messages[messages.length - 1];

  const [shown, setShown] = useState<Message | null>(null);
  const [textVisible, setTextVisible] = useState(false);

  useEffect(() => {
    if (!current) return;
    if (shown && shown.id === current.id) return;

    setTextVisible(false);
    const swap = window.setTimeout(() => {
      setShown(current);
      setTextVisible(true);
    }, 260);
    return () => window.clearTimeout(swap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const hot = shown?.intensity === "hot";

  return (
    <div
      style={{
        width: PANEL_WIDTH,
        maxWidth: "calc(100vw - 48px)",
        textAlign: "center",
        pointerEvents: "auto",
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!voiceUnlockedRef.current) {
          voiceUnlockedRef.current = true;
          unlock();
        }
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 9,
          marginBottom: 16,
          opacity: 0.85,
        }}
      >
        <span
          className={live ? "animate-pulse" : undefined}
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: live ? "#ff6b18" : "#555",
            boxShadow: live ? "0 0 8px rgba(255,107,24,0.7)" : "none",
          }}
        />
        <span style={{ fontSize: 12, fontWeight: 500, color: "#ffc59a", letterSpacing: "0.005em" }}>
          {MATCH.home}
        </span>
        <span
          style={{
            fontSize: 14,
            fontWeight: 700,
            color: "#ff8c32",
            fontVariantNumeric: "tabular-nums",
            textShadow: "0 0 12px rgba(255,107,24,0.45)",
          }}
        >
          {MATCH.homeScore}:{MATCH.awayScore}
        </span>
        <span style={{ fontSize: 12, fontWeight: 500, color: "#ffc59a", letterSpacing: "0.005em" }}>
          {MATCH.away}
        </span>
        <span
          style={{
            fontSize: 11,
            color: "rgba(255,170,110,0.6)",
            fontVariantNumeric: "tabular-nums",
            marginLeft: 2,
          }}
        >
          {minute}&apos;
        </span>
        <button
          type="button"
          onClick={() => {
            if (!voiceUnlockedRef.current) {
              voiceUnlockedRef.current = true;
              unlock();
            }
            if (voiceOn) stop();
            setVoiceOn((v) => !v);
          }}
          aria-label={voiceOn ? "Mute voice" : "Enable voice"}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 24,
            height: 24,
            padding: 0,
            border: "none",
            background: "transparent",
            color: voiceOn ? "#ff9d4d" : "#666",
            cursor: "pointer",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            {voiceOn ? (
              <path
                d="M11 5L6 9H3v6h3l5 4V5zM15 9a4 4 0 0 1 0 6M17 7a7 7 0 0 1 0 10"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M11 5L6 9H3v6h3l5 4V5zM16 9l5 6M21 9l-5 6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            )}
          </svg>
        </button>
      </div>

      <div
        style={{
          height: 132,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span
          style={{
            display: "block",
            height: 14,
            marginBottom: 8,
            fontSize: 9,
            fontWeight: 700,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: "rgba(255,150,70,0.7)",
            opacity: textVisible ? 1 : 0,
            transform: textVisible ? "translateY(0)" : "translateY(6px)",
            transition: "opacity 0.4s ease, transform 0.4s ease",
          }}
        >
          {shown?.section ?? ""}
        </span>

        <p
          style={{
            margin: "0 auto",
            maxWidth: 288,
            fontSize: 12,
            lineHeight: 1.6,
            fontWeight: 500,
            letterSpacing: "0.005em",
            color: "#ffc59a",
            textShadow:
              "0 1px 2px rgba(0,0,0,0.92), 0 0 18px rgba(0,0,0,0.8), 0 0 26px rgba(255,107,24,0.28)",
            opacity: textVisible ? 1 : 0,
            transform: textVisible ? "translateY(0)" : "translateY(8px)",
            transition:
              "opacity 0.45s ease, transform 0.45s ease, font-size 0.3s ease, color 0.3s ease",
          }}
        >
          {shown?.text}
        </p>
      </div>
    </div>
  );
}
