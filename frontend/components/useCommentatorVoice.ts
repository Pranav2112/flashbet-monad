"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Intensity = "calm" | "build" | "hot";

interface QueueItem {
  text: string;
  intensity?: Intensity;
  id: string;
}

function pickVoice(voices: SpeechSynthesisVoice[]) {
  const preferred = [
    "Daniel",
    "Alex",
    "Ryan",
    "Tom",
    "Google UK English Male",
    "Microsoft Ryan Online",
    "Microsoft Ryan",
    "Aaron",
    "Fred",
    "Samantha",
  ];

  for (const name of preferred) {
    const match = voices.find((v) => v.name.includes(name) && v.lang.startsWith("en"));
    if (match) return match;
  }

  return (
    voices.find((v) => v.lang === "en-GB") ??
    voices.find((v) => v.lang.startsWith("en")) ??
    voices[0] ??
    null
  );
}

function prepareForSpeech(text: string, intensity?: Intensity) {
  let spoken = text
    .replace(/—/g, intensity === "hot" ? "! " : ", ")
    .replace(/'/g, "'")
    .replace(/;/g, ",")
    .trim();

  if (intensity === "hot" && !spoken.endsWith("!")) {
    spoken = spoken.replace(/\.$/, "!");
  }

  return spoken;
}

function splitIntoChunks(text: string): string[] {
  const prepared = text.replace(/([.!?])\s+/g, "$1|").replace(/,\s+/g, ",|");
  const parts = prepared.split("|").map((p) => p.trim()).filter(Boolean);

  if (parts.length <= 1 && text.length > 60) {
    return text.split(/,\s+/).map((p) => p.trim()).filter(Boolean);
  }

  return parts.length > 0 ? parts : [text];
}

function prosody(intensity?: Intensity) {
  if (intensity === "hot") {
    return { rate: 1.06, pitch: 1.06, gap: 130 };
  }
  if (intensity === "build") {
    return { rate: 0.99, pitch: 1.02, gap: 170 };
  }
  return { rate: 0.94, pitch: 1.0, gap: 210 };
}

export function useCommentatorVoice(
  enabled: boolean,
  onChunk?: (chunk: string) => void
) {
  const [speaking, setSpeaking] = useState(false);
  const [ready, setReady] = useState(false);
  const [spokenChunk, setSpokenChunk] = useState("");
  const queueRef = useRef<QueueItem[]>([]);
  const processingRef = useRef(false);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const enabledRef = useRef(enabled);
  const onChunkRef = useRef(onChunk);
  const gapTimerRef = useRef<number | null>(null);

  enabledRef.current = enabled;
  onChunkRef.current = onChunk;

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        voiceRef.current = pickVoice(voices);
        setReady(true);
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);

    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
      if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
      window.speechSynthesis.cancel();
    };
  }, []);

  const speakChunks = useCallback((item: QueueItem, onDone: () => void) => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      onDone();
      return;
    }

    const prepared = prepareForSpeech(item.text, item.intensity);
    const chunks = splitIntoChunks(prepared);
    const { rate, pitch, gap } = prosody(item.intensity);
    let index = 0;

    const speakNext = () => {
      if (!enabledRef.current || index >= chunks.length) {
        setSpokenChunk("");
        onDone();
        return;
      }

      const chunk = chunks[index];
      setSpokenChunk(chunk);
      onChunkRef.current?.(chunk);

      const utterance = new SpeechSynthesisUtterance(chunk);
      const voice = voiceRef.current;
      if (voice) utterance.voice = voice;

      const chunkHot = item.intensity === "hot" && index === chunks.length - 1;

      utterance.rate = chunkHot ? rate + 0.05 : rate;
      utterance.pitch = chunkHot ? pitch + 0.05 : pitch;
      utterance.volume = 1;

      utterance.onend = () => {
        index += 1;
        if (index < chunks.length) {
          gapTimerRef.current = window.setTimeout(speakNext, gap);
        } else {
          setSpokenChunk("");
          onDone();
        }
      };

      utterance.onerror = () => {
        index += 1;
        if (index < chunks.length) {
          gapTimerRef.current = window.setTimeout(speakNext, gap);
        } else {
          setSpokenChunk("");
          onDone();
        }
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  }, []);

  const processQueue = useCallback(() => {
    if (
      processingRef.current ||
      !enabledRef.current ||
      queueRef.current.length === 0
    ) {
      return;
    }

    const item = queueRef.current.shift()!;
    processingRef.current = true;
    setSpeaking(true);

    speakChunks(item, () => {
      processingRef.current = false;
      setSpeaking(false);
      setSpokenChunk("");
      processQueue();
    });
  }, [speakChunks]);

  const speak = useCallback(
    (text: string, id: string, intensity?: Intensity) => {
      if (!enabledRef.current) return;
      queueRef.current.push({ text, intensity, id });
      processQueue();
    },
    [processQueue]
  );

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    window.speechSynthesis.cancel();
    queueRef.current = [];
    processingRef.current = false;
    setSpeaking(false);
    setSpokenChunk("");
  }, []);

  const unlock = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.resume();
    const u = new SpeechSynthesisUtterance("");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    window.speechSynthesis.cancel();
  }, []);

  return { speak, stop, unlock, speaking, spokenChunk, ready };
}
