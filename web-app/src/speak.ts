import { api, type Pack } from "./api";
import type { Played } from "./audio";
import type { Profile } from "./profile";

const VOICE_WAIT_MS = 1000;
const CHUNK_CHARS = 200; // the server's limit per request
// The English voice has a small daily quota. The Telugu voice is local and free.
const MAX_CHUNKS: Record<Profile["medium"], number> = { en: 4, te: 10 };

/** Whether our server can read this language aloud. */
export function serverSpeaks(pack: Pick<Pack, "tts" | "tts_te">, medium: Profile["medium"]) {
  return (medium === "te" ? pack.tts_te : pack.tts) === "ready";
}

export function splitForSpeech(text: string, limit: number): string[] {
  const chunks: string[] = [];
  const add = (piece: string, startNew: boolean) => {
    const last = chunks.at(-1);
    if (!startNew && last !== undefined && last.length + piece.length + 1 <= limit) {
      chunks[chunks.length - 1] = `${last} ${piece}`;
    } else {
      chunks.push(piece.slice(0, limit));
    }
  };
  for (const sentence of text.trim().split(/(?<=[.!?])\s+/).filter(Boolean)) {
    if (sentence.length <= limit) {
      add(sentence, false);
    } else {
      // A long sentence starts its own chunk, so the pause falls between sentences.
      sentence.split(/\s+/).forEach((word, index) => add(word, index === 0));
    }
  }
  return chunks;
}

function playBlob(blob: Blob, signal: AbortSignal): Promise<Played> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const finish = (result: Played) => {
      signal.removeEventListener("abort", abort);
      URL.revokeObjectURL(url);
      resolve(result);
    };
    const abort = () => {
      audio.pause();
      finish("aborted");
    };
    audio.onended = () => finish("done");
    audio.onerror = () => finish("missing");
    signal.addEventListener("abort", abort, { once: true });
    audio.play().catch(() => finish("blocked"));
  });
}

/** Returns null when the browser should try instead. */
async function speakFromServer(
  text: string,
  medium: Profile["medium"],
  signal: AbortSignal,
): Promise<Played | null> {
  let spoken = 0;
  for (const chunk of splitForSpeech(text, CHUNK_CHARS).slice(0, MAX_CHUNKS[medium])) {
    try {
      const audio = await api.speak(chunk, medium, signal);
      if (signal.aborted) return "aborted";
      const result = await playBlob(audio, signal);
      if (result !== "done") return result === "missing" && spoken === 0 ? null : result;
      spoken += 1;
    } catch {
      if (signal.aborted) return "aborted";
      return spoken === 0 ? null : "missing";
    }
  }
  return "done";
}

function voices(): Promise<SpeechSynthesisVoice[]> {
  const ready = speechSynthesis.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const done = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", done, { once: true });
    window.setTimeout(done, VOICE_WAIT_MS);
  });
}

/**
 * Reads generated text aloud with a server voice, or else a browser voice.
 * Many desktops have no Telugu voice: the text on screen is then the answer.
 */
export async function speak(
  text: string,
  medium: Profile["medium"],
  signal: AbortSignal,
  fromServer = false,
): Promise<Played> {
  if (fromServer) {
    const result = await speakFromServer(text, medium, signal);
    if (result !== null) return result;
  }
  if (!("speechSynthesis" in window)) return "missing";
  const voice = (await voices()).find((v) => v.lang.toLowerCase().startsWith(medium));
  if (signal.aborted) return "aborted";
  if (!voice) return "missing";
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    const finish = (result: Played) => {
      signal.removeEventListener("abort", abort);
      resolve(result);
    };
    const abort = () => {
      speechSynthesis.cancel();
      finish("aborted");
    };
    utterance.onend = () => finish("done");
    utterance.onerror = () => finish("missing");
    signal.addEventListener("abort", abort, { once: true });
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  });
}
