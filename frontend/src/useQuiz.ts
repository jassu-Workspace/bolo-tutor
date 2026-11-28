import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { api, ApiError, type Pack } from "./api";
import { play } from "./audio";
import type { Profile } from "./profile";
import { record, today } from "./progress";
import { initialQuiz, quizReducer, type QuizItem } from "./quizRun";
import { serverSpeaks, speak } from "./speak";
import { listen } from "./speech";
import type { CardView } from "./tutor";

const ANSWER_SILENCE_MS = 10000;

type Source = { kind: "lessons"; cards: CardView[] } | { kind: "generated"; quizId: string };
export type Reply = { transcript: string } | { choice: number };

export function useQuiz(pack: Pack, profile: Profile) {
  const [state, dispatch] = useReducer(quizReducer, initialQuiz);
  const [interim, setInterim] = useState("");
  const source = useRef<Source | null>(null);
  const running = useRef<AbortController | null>(null);

  const begin = useCallback(() => {
    running.current?.abort();
    running.current = new AbortController();
    setInterim("");
    return running.current.signal;
  }, []);

  useEffect(() => () => running.current?.abort(), []);

  async function present(items: QuizItem[], index: number, signal: AbortSignal) {
    const item = items[index];
    if (!item) return;
    const options = item.options?.map((text, i) => `${i + 1}. ${text}.`).join(" ") ?? "";
    const played = item.clip
      ? await play([item.clip], signal)
      : await speak(`${item.question} ${options}`, profile.medium, signal, serverSpeaks(pack, profile.medium));
    // Without audio the student needs reading time, so they tap the mic themselves.
    if (played === "done") await answerByVoice(items, index, signal);
  }

  async function submit(items: QuizItem[], index: number, reply: Reply, signal: AbortSignal) {
    const item = items[index];
    const from = source.current;
    if (!item || !from) return;
    dispatch({ type: "check" });
    try {
      if (from.kind === "lessons") {
        const card = from.cards[index];
        if (!card || !("transcript" in reply)) return;
        // Attempt 2: a quiz gives one try, so a wrong reply reveals the solution.
        const { verdict } = await api.check(card.id, reply.transcript, 2, signal);
        if (signal.aborted) return;
        if (verdict === "unclear") return dispatch({ type: "unclear" });
        const correct = verdict === "correct";
        record(card.id, correct, today());
        const line = correct ? pack.phrases.correct : card.check.solution;
        dispatch({ type: "graded", correct, answer: card.check.solution.display, why: "" });
        if (line) await play([line.clip], signal);
      } else {
        const body = { quiz_id: from.quizId, index, ...reply };
        const graded = await api.quizAnswer(body, signal);
        if (signal.aborted) return;
        if (graded.verdict === "unclear" || graded.answer === null) {
          return dispatch({ type: "unclear" });
        }
        const answer = item.options?.[graded.answer] ?? "";
        const correct = graded.verdict === "correct";
        dispatch({ type: "graded", correct, answer, why: graded.why ?? "" });
        const line = `${answer}. ${graded.why ?? ""}`;
        await speak(line, profile.medium, signal, serverSpeaks(pack, profile.medium));
      }
    } catch {
      if (!signal.aborted) dispatch({ type: "problem", notice: "server" });
    }
  }

  async function answerByVoice(items: QuizItem[], index: number, signal: AbortSignal) {
    if (signal.aborted) return;
    setInterim("");
    dispatch({ type: "listen" });
    const heard = await listen({
      signal,
      medium: profile.medium,
      cloud: pack.stt === "ready",
      silenceMs: ANSWER_SILENCE_MS,
      onInterim: setInterim,
    });
    if (signal.aborted) return;
    if (heard.ok) return submit(items, index, { transcript: heard.text }, signal);
    if (heard.reason !== "aborted") dispatch({ type: "problem", notice: heard.reason });
  }

  async function load(make: (signal: AbortSignal) => Promise<[Source, QuizItem[]]>) {
    const signal = begin();
    dispatch({ type: "load" });
    try {
      const [from, items] = await make(signal);
      if (signal.aborted) return;
      source.current = from;
      dispatch({ type: "start", items });
      await present(items, 0, signal);
    } catch (error) {
      if (signal.aborted) return;
      const detail = error instanceof ApiError ? error.detail : "";
      dispatch({ type: "problem", notice: detail || "server" });
    }
  }

  return {
    state,
    interim,
    startLessons() {
      void load(async (signal) => {
        const cards = await Promise.all(pack.cards.map((card) => api.card(card.id, signal)));
        const items = cards.map((card) => ({
          key: card.id,
          question: card.check.question.display,
          options: null,
          clip: card.check.question.clip,
        }));
        return [{ kind: "lessons", cards }, items];
      });
    },
    startGenerated(subject: string, topic: string, count: number) {
      void load(async (signal) => {
        const quiz = await api.quiz({ subject, topic, count, profile }, signal);
        const items = quiz.questions.map((question, index) => ({
          key: String(index),
          ...question,
        }));
        return [{ kind: "generated", quizId: quiz.quiz_id }, items];
      });
    },
    pressMic() {
      // While listening, a second press restarts the microphone.
      void answerByVoice(state.items, state.index, begin());
    },
    reply(reply: Reply) {
      void submit(state.items, state.index, reply, begin());
    },
    next() {
      const signal = begin();
      dispatch({ type: "next" });
      void present(state.items, state.index + 1, signal);
    },
    reset() {
      begin();
      dispatch({ type: "reset" });
    },
  };
}
