import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { api, ApiError, type Pack } from "./api";
import { play } from "./audio";
import type { Profile } from "./profile";
import { record, today } from "./progress";
import { serverSpeaks, speak } from "./speak";
import { listen } from "./speech";
import { initialState, reducer, type CardView } from "./tutor";

const DOUBT_SILENCE_MS = 6000;
const ANSWER_SILENCE_MS = 10000; // longer, so the student can work out a sum

/** Runs the voice loop. Every student action cancels whatever was running before it. */
export function useTutor(pack: Pack, profile: Profile) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [interim, setInterim] = useState("");
  const running = useRef<AbortController | null>(null);

  const begin = useCallback(() => {
    running.current?.abort();
    running.current = new AbortController();
    setInterim("");
    return running.current.signal;
  }, []);

  useEffect(() => () => running.current?.abort(), []);

  const say = (keys: string[], signal: AbortSignal) =>
    play(keys.flatMap((key) => pack.phrases[key]?.clip ?? []), signal);

  async function grade(card: CardView, text: string, attempt: 1 | 2, signal: AbortSignal) {
    dispatch({ type: "heard", text });
    try {
      const { verdict } = await api.check(card.id, text, attempt, signal);
      if (signal.aborted) return;
      dispatch({ type: "verdict", verdict });
      if (verdict === "correct") {
        record(card.id, true, today());
        await say(["correct"], signal);
      } else if (verdict === "retry") {
        record(card.id, false, today());
        await play([card.check.hint.clip], signal);
        const played = await say(["try_again"], signal);
        if (played === "done") await answerByVoice(card, 2, signal);
      } else if (verdict === "reveal") {
        record(card.id, false, today());
        await play([card.check.solution.clip], signal);
      } else {
        await say(["speak_up"], signal);
      }
    } catch {
      if (!signal.aborted) dispatch({ type: "failed" });
    }
  }

  async function answerByVoice(card: CardView, attempt: 1 | 2, signal: AbortSignal) {
    if (signal.aborted) return;
    setInterim("");
    dispatch({ type: "answerListen" });
    const heard = await listen({
      signal,
      medium: profile.medium,
      cloud: pack.stt === "ready",
      silenceMs: ANSWER_SILENCE_MS,
      onInterim: setInterim,
    });
    if (signal.aborted) return;
    if (heard.ok) return grade(card, heard.text, attempt, signal);
    if (heard.reason === "aborted") return;
    dispatch({ type: "speechError", reason: heard.reason });
    if (heard.reason === "no-speech") await say(["speak_up"], signal);
  }

  async function askQuestion(card: CardView, signal: AbortSignal) {
    const played = await play([card.check.question.clip], signal);
    // Without audio the student needs reading time, so they tap the mic themselves.
    if (played === "done" && !state.fallback) await answerByVoice(card, 1, signal);
  }

  async function teach(card: CardView, signal: AbortSignal) {
    const played = await play([...card.steps, card.example].map((line) => line.clip), signal);
    if (signal.aborted || played === "blocked") return;
    if (played === "missing") return; // text only: the student presses "go to question"
    dispatch({ type: "explained" });
    await askQuestion(card, signal);
  }

  async function solveDoubt(text: string, signal: AbortSignal) {
    dispatch({ type: "heard", text });
    try {
      const result = await api.ask(text, profile, signal);
      if (signal.aborted) return;
      dispatch({ type: "asked", result });
      if (result.card) await teach(result.card, signal);
      else if (result.generated) {
        const { steps, example, spoken } = result.generated;
        const aloud = (profile.medium === "te" && spoken) || [...steps, example].join(" ");
        await speak(aloud, profile.medium, signal, serverSpeaks(pack, profile.medium));
      } else if (!result.ai_failed) {
        await say([result.status === "ambiguous" ? "did_you_mean" : "out_of_chapter"], signal);
      }
    } catch (error) {
      if (!signal.aborted) {
        dispatch({ type: "failed", busy: error instanceof ApiError && error.status === 429 });
      }
    }
  }

  async function askByVoice() {
    const signal = begin();
    dispatch({ type: "listen" });
    const heard = await listen({
      signal,
      medium: profile.medium,
      cloud: pack.stt === "ready",
      silenceMs: DOUBT_SILENCE_MS,
      onInterim: setInterim,
    });
    if (signal.aborted) return;
    if (heard.ok) return solveDoubt(heard.text, signal);
    if (heard.reason === "aborted") return;
    dispatch({ type: "speechError", reason: heard.reason });
    if (heard.reason === "no-speech") await say(["listening"], signal);
  }

  const awaitingAnswer = state.phase === "asking" || state.phase === "answering";

  return {
    state,
    interim,
    pressMic() {
      if (state.card && awaitingAnswer) {
        void answerByVoice(state.card, state.attempt, begin());
      } else {
        void askByVoice();
      }
    },
    newDoubt() {
      void askByVoice();
    },
    submitText(text: string) {
      const signal = begin();
      if (state.card && awaitingAnswer) {
        dispatch({ type: "answerListen" });
        void grade(state.card, text, state.attempt, signal);
      } else {
        dispatch({ type: "listen" });
        void solveDoubt(text, signal);
      }
    },
    async pickCard(id: string) {
      const signal = begin();
      try {
        const card = await api.card(id, signal);
        if (signal.aborted) return;
        dispatch({ type: "card", card });
        await teach(card, signal);
      } catch {
        if (!signal.aborted) dispatch({ type: "failed" });
      }
    },
    goToQuestion() {
      if (!state.card) return;
      const signal = begin();
      dispatch({ type: "explained" });
      void askQuestion(state.card, signal);
    },
  };
}
