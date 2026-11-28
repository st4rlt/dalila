"use client";

// Dalila reads an answer aloud (POST /tts, Gemini voice). Long answers come in parts: the first
// part is short, so she starts speaking within seconds; the next part is fetched while the current
// one plays. One answer plays at a time. Audio is kept in memory, so "listen again" is instant.
import { create } from "zustand";
import { API_URL, USE_MOCK } from "./config";

const AUTO_KEY = "dalila.autoRead";

/** The voice needs the Dalila server (no voice in demo mode). */
export const TTS_AVAILABLE = !USE_MOCK;

interface SpeechState {
  /** Message being read (from the click until the last part ends). */
  playingId: string | null;
  /** Message waiting for its first audio part. */
  loadingId: string | null;
  /** Message whose audio could not be made (shown for a few seconds). */
  failedId: string | null;
  /** Audio is actually playing (Dalila's bubble pulses). */
  speaking: boolean;
  /** Read every new answer aloud. */
  autoRead: boolean;
  setAutoRead: (on: boolean) => void;
}

export const useSpeech = create<SpeechState>((set) => ({
  playingId: null,
  loadingId: null,
  failedId: null,
  speaking: false,
  autoRead: false,
  setAutoRead: (autoRead) => {
    try {
      localStorage.setItem(AUTO_KEY, autoRead ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
    if (!autoRead) stopSpeaking();
    set({ autoRead });
  },
}));

/** Read the remembered auto-read choice once, in the browser. */
export function restoreAutoRead() {
  try {
    useSpeech.setState({ autoRead: localStorage.getItem(AUTO_KEY) === "1" });
  } catch {
    /* storage unavailable */
  }
}

type Part = { blob: Blob; parts: number };
const parts = new Map<string, Promise<Part>>(); // `${logId}:${part}` -> audio

function fetchPart(logId: number, message: string, part: number): Promise<Part> {
  const key = `${logId}:${part}`;
  let p = parts.get(key);
  if (!p) {
    p = fetch(`${API_URL}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ log_id: logId, message, part }),
    }).then(async (r) => {
      if (!r.ok) throw new Error(`tts ${r.status}`);
      return { blob: await r.blob(), parts: Number(r.headers.get("X-Parts")) || 1 };
    });
    p.catch(() => parts.delete(key)); // a failed part can be asked again later
    parts.set(key, p);
  }
  return p;
}

let current: { id: string; audio: HTMLAudioElement | null } | null = null;

function play(run: NonNullable<typeof current>, blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    run.audio = audio;
    const done = (ok: boolean) => {
      URL.revokeObjectURL(url);
      if (ok) resolve();
      else reject(new Error("playback"));
    };
    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    audio.onpause = () => {
      if (current !== run) done(true); // stopped: end quietly
    };
    audio.play().then(
      () => current === run && useSpeech.setState({ speaking: true, loadingId: null }),
      () => done(false),
    );
  });
}

/** Read one answer aloud (stops any other). `message` must be the answer's exact text. */
export async function speak(id: string, logId: number, message: string): Promise<void> {
  stopSpeaking();
  const run = { id, audio: null as HTMLAudioElement | null };
  current = run;
  useSpeech.setState({ playingId: id, loadingId: id, failedId: null, speaking: false });
  try {
    let next = fetchPart(logId, message, 0);
    for (let i = 0; ; i++) {
      const p = await next;
      if (current !== run) return;
      if (i + 1 < p.parts) {
        next = fetchPart(logId, message, i + 1); // made while this part plays
        next.catch(() => {});
      }
      await play(run, p.blob);
      if (current !== run) return;
      if (i + 1 >= p.parts) break;
      useSpeech.setState({ speaking: false });
    }
    current = null;
    useSpeech.setState({ playingId: null, loadingId: null, speaking: false });
  } catch {
    if (current !== run) return;
    current = null;
    useSpeech.setState({ playingId: null, loadingId: null, speaking: false, failedId: id });
    setTimeout(() => useSpeech.getState().failedId === id && useSpeech.setState({ failedId: null }), 4000);
  }
}

export function stopSpeaking() {
  const run = current;
  current = null;
  run?.audio?.pause();
  if (run) useSpeech.setState({ playingId: null, loadingId: null, speaking: false });
}
