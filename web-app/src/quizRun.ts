/** Pure state for one quiz, from setup to the score. */

export type QuizItem = {
  key: string; // lesson card id, or the question number of a generated quiz
  question: string;
  options: string[] | null; // null for a spoken open answer
  clip?: string;
};
export type QuizOutcome = { correct: boolean; answer: string; why: string };
export type QuizResult = QuizOutcome & { question: string };

export type QuizState = {
  phase: "setup" | "loading" | "asking" | "listening" | "checking" | "reviewed" | "done";
  items: QuizItem[];
  index: number;
  results: QuizResult[];
  notice: string | null;
};

export type QuizEvent =
  | { type: "load" }
  | { type: "start"; items: QuizItem[] }
  | { type: "listen" }
  | { type: "check" }
  | ({ type: "graded" } & QuizOutcome)
  | { type: "unclear" }
  | { type: "problem"; notice: string }
  | { type: "next" }
  | { type: "reset" };

export const initialQuiz: QuizState = {
  phase: "setup",
  items: [],
  index: 0,
  results: [],
  notice: null,
};

/** Events that do not fit the phase are ignored, so late async results are harmless. */
export function quizReducer(state: QuizState, event: QuizEvent): QuizState {
  const answering = state.phase === "asking" || state.phase === "listening";
  switch (event.type) {
    case "load":
      return { ...initialQuiz, phase: "loading" };
    case "start":
      if (state.phase !== "loading") return state;
      if (event.items.length === 0) return { ...initialQuiz, notice: "empty" };
      return { ...initialQuiz, phase: "asking", items: event.items };
    case "listen":
      return state.phase === "asking" ? { ...state, phase: "listening", notice: null } : state;
    case "check":
      return answering ? { ...state, phase: "checking", notice: null } : state;
    case "graded": {
      const item = state.items[state.index];
      if (state.phase !== "checking" || !item) return state;
      const { correct, answer, why } = event;
      const result = { question: item.question, correct, answer, why };
      return { ...state, phase: "reviewed", results: [...state.results, result] };
    }
    case "unclear":
      return state.phase === "checking" ? { ...state, phase: "asking", notice: "unclear" } : state;
    case "problem":
      if (state.phase === "loading") return { ...initialQuiz, notice: event.notice };
      return answering || state.phase === "checking"
        ? { ...state, phase: "asking", notice: event.notice }
        : state;
    case "next":
      if (state.phase !== "reviewed") return state;
      return state.index + 1 < state.items.length
        ? { ...state, phase: "asking", index: state.index + 1, notice: null }
        : { ...state, phase: "done" };
    case "reset":
      return initialQuiz;
  }
}

export function score(state: QuizState): { correct: number; total: number } {
  return {
    correct: state.results.filter((result) => result.correct).length,
    total: state.items.length,
  };
}
