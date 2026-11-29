import { Capacitor } from "@capacitor/core";
import { api } from "./api";
import type { Profile } from "./profile";
import { canRecord, record } from "./recorder";
import type { SpeechFailure } from "./tutor";

export type Heard = { ok: true; text: string } | { ok: false; reason: SpeechFailure | "aborted" };

// The Web Speech API is not in TypeScript's DOM types in every browser spelling.
type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionClass = new () => Recognition;

const FAILURES: Record<string, SpeechFailure | "aborted"> = {
  "not-allowed": "denied",
  "service-not-allowed": "denied",
  "audio-capture": "denied",
  "no-speech": "no-speech",
  "language-not-supported": "unsupported",
  aborted: "aborted",
};

const MAX_TRANSCRIPT = 500;

/** Telugu medium also covers English words mixed into Telugu speech. */
export function recognitionLanguage(medium: Profile["medium"]): string {
  return medium === "en" ? "en-IN" : "te-IN";
}

function recognitionClass(): RecognitionClass | undefined {
  const host = window as unknown as Record<string, RecognitionClass | undefined>;
  return host.SpeechRecognition ?? host.webkitSpeechRecognition;
}

export type ListenOptions = {
  signal: AbortSignal;
  medium: Profile["medium"];
  silenceMs: number;
  cloud?: boolean; // the server can transcribe recordings
  onInterim?: (text: string) => void;
};

export async function listen(options: ListenOptions): Promise<Heard> {
  const { signal, medium, silenceMs, cloud } = options;
  if (!window.isSecureContext) return { ok: false, reason: "insecure" };
  if (cloud && canRecord()) {
    const recording = await record(signal, silenceMs);
    if (!recording.ok && recording.reason !== "unsupported") return recording;
    if (recording.ok) {
      try {
        const text = await api.transcribe(recording.audio, medium, signal);
        return text ? { ok: true, text } : { ok: false, reason: "no-speech" };
      } catch {
        if (signal.aborted) return { ok: false, reason: "aborted" };
      }
    }
    // The server could not transcribe: the student speaks once more to the device.
  }
  if (Capacitor.isNativePlatform()) {
    const { listenNative } = await import("./native");
    return listenNative(options);
  }
  return listenInBrowser(options);
}

function listenInBrowser(options: ListenOptions): Promise<Heard> {
  const { signal, medium, silenceMs, onInterim } = options;
  const Class = recognitionClass();
  if (!Class) return Promise.resolve({ ok: false, reason: "unsupported" });
  if (signal.aborted) return Promise.resolve({ ok: false, reason: "aborted" });

  return new Promise((resolve) => {
    const recognition = new Class();
    recognition.lang = recognitionLanguage(medium);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let text = "";
    let failure: SpeechFailure | "aborted" | null = null;
    let timer = 0;
    const restartTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => recognition.stop(), silenceMs);
    };
    const abort = () => {
      failure = "aborted";
      recognition.abort();
    };
    const finish = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      const said = text.trim().slice(0, MAX_TRANSCRIPT);
      if (failure === "aborted") resolve({ ok: false, reason: "aborted" });
      else if (said) resolve({ ok: true, text: said });
      else resolve({ ok: false, reason: failure ?? "no-speech" });
    };

    recognition.onresult = (event) => {
      text = Array.from(event.results, (result) => result[0]?.transcript ?? "").join(" ");
      onInterim?.(text);
      restartTimer();
    };
    recognition.onerror = (event) => {
      failure = FAILURES[event.error] ?? "network";
    };
    recognition.onend = finish;
    signal.addEventListener("abort", abort, { once: true });
    restartTimer();
    try {
      recognition.start();
    } catch {
      failure = "network";
      finish();
    }
  });
}
