import type { Played } from "./audio";
import type { Profile } from "./profile";

const VOICE_WAIT_MS = 1000;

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
 * Reads generated text aloud when this browser has a voice for the language.
 * Many desktops have no Telugu voice: the text on screen is then the answer.
 */
export async function speak(
  text: string,
  medium: Profile["medium"],
  signal: AbortSignal,
): Promise<Played> {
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
