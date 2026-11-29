import { apiUrl } from "./server";

export type Played = "done" | "blocked" | "missing" | "aborted";

function playOne(clip: string, signal: AbortSignal): Promise<Played> {
  return new Promise((resolve) => {
    const audio = new Audio(apiUrl(`/audio/${encodeURIComponent(clip)}.mp3`));
    const finish = (result: Played) => {
      signal.removeEventListener("abort", abort);
      resolve(result);
    };
    const abort = () => {
      audio.pause();
      finish("aborted");
    };
    audio.onended = () => finish("done");
    audio.onerror = () => finish("missing");
    signal.addEventListener("abort", abort, { once: true });
    audio.play().catch((error: unknown) => {
      finish(error instanceof DOMException && error.name === "NotAllowedError" ? "blocked" : "missing");
    });
  });
}

/** Plays clips in order. The screen always shows the same text, so a missing clip is not fatal. */
export async function play(clips: string[], signal: AbortSignal): Promise<Played> {
  let result: Played = "done";
  for (const clip of clips) {
    if (signal.aborted) return "aborted";
    const outcome = await playOne(clip, signal);
    if (outcome === "aborted" || outcome === "blocked") return outcome;
    if (outcome === "missing") result = "missing";
  }
  return result;
}
