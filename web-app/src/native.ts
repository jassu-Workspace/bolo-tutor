/** Speech recognition inside the Android app, where the web view has none of its own. */
import { SpeechRecognition } from "@capgo/capacitor-speech-recognition";
import { recognitionLanguage, type Heard, type ListenOptions } from "./speech";
import type { SpeechFailure } from "./tutor";

/** The part of the plugin the app uses, so tests can stand in for the phone. */
export type NativeRecognizer = {
  available(): Promise<{ available: boolean }>;
  requestPermissions(): Promise<{ speechRecognition: string }>;
  start(options: {
    language: string;
    maxResults: number;
    partialResults: boolean;
    popup: boolean;
  }): Promise<{ matches?: string[] }>;
  stop(): Promise<void>;
};

const LONGEST_MS = 20_000;
const MAX_TRANSCRIPT = 500;

// The plugin rejects with Android's error text. 12 and 13 mean the language is not available.
const FAILURES: [RegExp, SpeechFailure][] = [
  [/no match|no speech/i, "no-speech"],
  [/permission/i, "denied"],
  [/error code: 1[23]\b|not available|not supported/i, "unsupported"],
];

export async function listenNative(
  { signal, medium }: ListenOptions,
  plugin: NativeRecognizer = SpeechRecognition,
): Promise<Heard> {
  const aborted: Heard = { ok: false, reason: "aborted" };
  try {
    if (!(await plugin.available()).available) return { ok: false, reason: "unsupported" };
    const { speechRecognition } = await plugin.requestPermissions();
    if (speechRecognition !== "granted") return { ok: false, reason: "denied" };
    if (signal.aborted) return aborted;

    let abort = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    const interrupted = new Promise<null>((resolve) => {
      abort = () => {
        void plugin.stop().catch(() => {});
        resolve(null);
      };
      signal.addEventListener("abort", abort, { once: true });
      timer = setTimeout(abort, LONGEST_MS);
    });
    try {
      const started = plugin.start({
        language: recognitionLanguage(medium),
        maxResults: 1,
        partialResults: false,
        popup: false,
      });
      const result = await Promise.race([started, interrupted]);
      if (signal.aborted) return aborted;
      const text = result?.matches?.[0]?.trim().slice(0, MAX_TRANSCRIPT);
      return text ? { ok: true, text } : { ok: false, reason: "no-speech" };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
    }
  } catch (error) {
    if (signal.aborted) return aborted;
    const message = error instanceof Error ? error.message : String(error);
    const known = FAILURES.find(([pattern]) => pattern.test(message));
    return { ok: false, reason: known?.[1] ?? "network" };
  }
}
