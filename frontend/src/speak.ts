import { api } from "./api";
import type { Played } from "./audio";
import type { Profile } from "./profile";

const VOICE_WAIT_MS = 1000;
const CHUNK_CHARS = 200; // the server's limit per request
const MAX_CHUNKS = 4; // protects a small daily quota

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

/** The server voice speaks English only. Returns null when the browser should try instead. */
async function speakFromServer(text: string, signal: AbortSignal): Promise<Played | null> {
  let spoken = 0;
  for (const chunk of splitForSpeech(text, CHUNK_CHARS).slice(0, MAX_CHUNKS)) {
    try {
      const audio = await api.speak(chunk, signal);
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
 * Reads generated text aloud with the server voice (English) or a browser voice.
 * Many desktops have no Telugu voice: the text on screen is then the answer.
 */
export async function speak(
  text: string,
  medium: Profile["medium"],
  signal: AbortSignal,
  cloud = false,
): Promise<Played> {
  if (cloud && medium === "en") {
    const result = await speakFromServer(text, signal);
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
