"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * useSpeak — speak a short string aloud, hands-free (you can't type while
 * running, so the verdict is read to you). Prefers ElevenLabs when
 * `NEXT_PUBLIC_ELEVENLABS_API_KEY` is set — the input the Best-Voice sponsor
 * track judges — and falls back to the browser's built-in `speechSynthesis`
 * so it always works with zero config or network. Self-contained: no shared
 * global state, safe to mount on a single page.
 */
const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";
const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb"; // "George" — warm, sporty read
const DEFAULT_MODEL = "eleven_flash_v2_5"; // lowest-latency model

function elevenLabsKey(): string | undefined {
  return process.env.NEXT_PUBLIC_ELEVENLABS_API_KEY || undefined;
}

/** Whether server-grade (ElevenLabs) voice is available in this browser. */
export function elevenLabsConfigured(): boolean {
  return typeof window !== "undefined" && Boolean(elevenLabsKey());
}

export function useSpeak() {
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  const hasBrowserTTS =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const cleanupAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    cleanupAudio();
    if (hasBrowserTTS) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [cleanupAudio, hasBrowserTTS]);

  const speakBrowser = useCallback(
    (text: string) => {
      if (!hasBrowserTTS) {
        setSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.03;
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utter);
    },
    [hasBrowserTTS],
  );

  const speak = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      stop();
      setSpeaking(true);

      const key = elevenLabsKey();
      if (!key) {
        speakBrowser(trimmed);
        return;
      }

      // ElevenLabs path — synthesize then play. Any failure degrades to the
      // browser voice so the verdict is always heard.
      try {
        const voiceId =
          process.env.NEXT_PUBLIC_ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID;
        const res = await fetch(`${ELEVENLABS_BASE}/text-to-speech/${voiceId}`, {
          method: "POST",
          headers: {
            "xi-api-key": key,
            "Content-Type": "application/json",
            Accept: "audio/mpeg",
          },
          body: JSON.stringify({
            text: trimmed,
            model_id: DEFAULT_MODEL,
            voice_settings: { stability: 0.4, similarity_boost: 0.7 },
          }),
        });
        if (!res.ok) {
          speakBrowser(trimmed);
          return;
        }
        const url = URL.createObjectURL(await res.blob());
        urlRef.current = url;
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          cleanupAudio();
          setSpeaking(false);
        };
        audio.onerror = () => {
          cleanupAudio();
          speakBrowser(trimmed);
        };
        await audio.play();
      } catch {
        cleanupAudio();
        speakBrowser(trimmed);
      }
    },
    [cleanupAudio, speakBrowser, stop],
  );

  // Silence any speech when the component unmounts.
  useEffect(() => stop, [stop]);

  return { speak, stop, speaking };
}
