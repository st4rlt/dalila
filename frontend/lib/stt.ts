"use client";

// The visitor talks to Dalila: record from the microphone, stop by itself after a short silence
// (or on a click), then POST /stt turns the recording into the question text.
import { create } from "zustand";
import { API_URL } from "./config";
import { useLang } from "./i18n";
import { TTS_AVAILABLE, stopSpeaking } from "./tts";

export type ListenError = "denied" | "unsupported" | "no_speech" | "unavailable" | "too_long";
type Phase = "idle" | "recording" | "transcribing";

interface ListenState {
  phase: Phase;
  /** 0..1, how loud the voice is right now (drives the little level bars). */
  level: number;
  seconds: number;
  error: ListenError | null;
}

export const useListen = create<ListenState>(() => ({ phase: "idle", level: 0, seconds: 0, error: null }));

/** Same server as the voice; needs a browser that can record (call it in the browser only). */
export const sttSupported = () =>
  TTS_AVAILABLE && typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

const MAX_SECONDS = 45;
const SILENCE_MS = 1400; // stop this long after the voice stops
const NO_SPEECH_MS = 7000; // nothing said at all: give up
const SPEECH_LEVEL = 0.045; // RMS above this = someone is talking

let session: { stop: (send: boolean, why?: ListenError) => void } | null = null;

const pickMime = () =>
  ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m)) ?? "";

function fail(error: ListenError) {
  useListen.setState({ phase: "idle", level: 0, seconds: 0, error });
  setTimeout(() => useListen.getState().error === error && useListen.setState({ error: null }), 5000);
}

async function transcribe(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append("audio", new File([blob], "question", { type: blob.type.split(";")[0] }));
  form.append("lang", useLang.getState().lang);
  const r = await fetch(`${API_URL}/stt`, { method: "POST", body: form });
  const body = (await r.json().catch(() => ({}))) as { text?: string; error?: string };
  if (r.ok && body.text) return body.text;
  throw new Error(body.error === "no_speech" ? "no_speech" : body.error === "too_long" ? "too_long" : "unavailable");
}

/**
 * Listen to one question. Resolves with the text said, or null (cancelled or failed: the error
 * is in `useListen`). Dalila stops talking when the visitor starts.
 */
export async function listen(): Promise<string | null> {
  if (session) return null;
  stopSpeaking();
  useListen.setState({ error: null });
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (e) {
    fail((e as DOMException)?.name === "NotAllowedError" ? "denied" : "unsupported");
    return null;
  }

  const mime = pickMime();
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  // Loudness, to stop by itself after the visitor stops talking.
  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const samples = new Float32Array(analyser.fftSize);

  return new Promise((resolve) => {
    const started = performance.now();
    let spoke = false;
    let lastVoice = started;
    let send = true;
    let why: ListenError | undefined;
    let timer = 0;

    const stop = (wantSend: boolean, reason?: ListenError) => {
      if (recorder.state === "inactive") return;
      send = wantSend;
      why = reason;
      recorder.stop();
    };
    session = { stop };

    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      const rms = Math.sqrt(sum / samples.length);
      const now = performance.now();
      if (rms > SPEECH_LEVEL) {
        spoke = true;
        lastVoice = now;
      }
      useListen.setState({ level: Math.min(1, rms * 8), seconds: Math.floor((now - started) / 1000) });
      if (spoke && now - lastVoice > SILENCE_MS) stop(true);
      else if (!spoke && now - started > NO_SPEECH_MS) stop(false, "no_speech");
      else if (now - started > MAX_SECONDS * 1000) stop(true);
    };

    recorder.onstop = async () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      session = null;
      if (!send) {
        if (why) fail(why);
        else useListen.setState({ phase: "idle", level: 0, seconds: 0 });
        return resolve(null);
      }
      useListen.setState({ phase: "transcribing", level: 0 });
      try {
        const text = await transcribe(new Blob(chunks, { type: recorder.mimeType || mime }));
        useListen.setState({ phase: "idle", seconds: 0 });
        resolve(text);
      } catch (e) {
        fail((e as Error).message as ListenError);
        resolve(null);
      }
    };

    recorder.start(250);
    useListen.setState({ phase: "recording", level: 0, seconds: 0 });
    timer = window.setInterval(tick, 80);
  });
}

/** Stop listening now: send what was said, or drop it. */
export function stopListening(send: boolean) {
  session?.stop(send);
}
