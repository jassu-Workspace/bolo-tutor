/** Records one spoken reply and stops on silence, for server-side transcription. */
import type { SpeechFailure } from "./tutor";

export type Recording =
  | { ok: true; audio: Blob }
  | { ok: false; reason: SpeechFailure | "aborted" };

const SPEECH_LEVEL = 0.015; // root-mean-square loudness that counts as speaking
const TRAILING_SILENCE_MS = 1500;
const LONGEST_MS = 15_000;
const TICK_MS = 100;

export function createSilenceGate({ waitMs }: { waitMs: number }) {
  let lastSpeech: number | null = null;
  return (level: number, elapsedMs: number): "listen" | "stop" | "empty" => {
    if (level > SPEECH_LEVEL) lastSpeech = elapsedMs;
    if (lastSpeech === null) return elapsedMs >= waitMs ? "empty" : "listen";
    const quiet = elapsedMs - lastSpeech >= TRAILING_SILENCE_MS;
    return quiet || elapsedMs >= LONGEST_MS ? "stop" : "listen";
  };
}

export function canRecord(): boolean {
  return typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

export async function record(signal: AbortSignal, waitMs: number): Promise<Recording> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return { ok: false, reason: "denied" };
  }
  const context = new AudioContext();
  const release = () => {
    stream.getTracks().forEach((track) => track.stop());
    void context.close();
  };
  try {
    if (signal.aborted) return { ok: false, reason: "aborted" };
    await context.resume();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);

    return await new Promise<Recording>((resolve) => {
      const gate = createSilenceGate({ waitMs });
      const started = performance.now();
      let outcome: "stop" | "empty" | "aborted" = "stop";
      const finish = (next: typeof outcome) => {
        if (recorder.state === "inactive") return;
        outcome = next;
        recorder.stop();
      };
      const timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const power = samples.reduce((sum, value) => sum + value * value, 0) / samples.length;
        const verdict = gate(Math.sqrt(power), performance.now() - started);
        if (verdict !== "listen") finish(verdict);
      }, TICK_MS);
      const abort = () => finish("aborted");
      recorder.onstop = () => {
        window.clearInterval(timer);
        signal.removeEventListener("abort", abort);
        if (outcome === "aborted") resolve({ ok: false, reason: "aborted" });
        else if (outcome === "empty") resolve({ ok: false, reason: "no-speech" });
        else resolve({ ok: true, audio: new Blob(chunks, { type: recorder.mimeType }) });
      };
      signal.addEventListener("abort", abort, { once: true });
      recorder.start();
    });
  } catch {
    return { ok: false, reason: "unsupported" };
  } finally {
    release();
  }
}
