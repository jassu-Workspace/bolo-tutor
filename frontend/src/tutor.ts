export type LineView = { display: string; clip: string };
export type CardRef = { id: string; title: string };
export type CardView = CardRef & {
  steps: LineView[];
  example: LineView;
  check: { question: LineView; hint: LineView; solution: LineView };
};
export type Generated = {
  title: string;
  steps: string[];
  example: string;
  spoken?: string | null; // Telugu text written for reading aloud
};
export type AskResult = {
  status: "answer" | "ambiguous" | "out_of_scope" | "generated";
  card: CardView | null;
  suggestions: CardRef[];
  generated?: Generated | null;
  ai_failed?: boolean;
};
export type Verdict = "correct" | "retry" | "reveal" | "unclear";
export type SpeechFailure = "unsupported" | "denied" | "insecure" | "no-speech" | "network";
export type Notice =
  | SpeechFailure
  | "did_you_mean"
  | "out_of_chapter"
  | "speak_up"
  | "ai_failed"
  | "busy"
  | "server";

export type Phase =
  | "idle"
  | "listening"
  | "thinking"
  | "explaining"
  | "asking"
  | "answering"
  | "feedback";

export type State = {
  phase: Phase;
  card: CardView | null;
  suggestions: CardRef[];
  generated: Generated | null; // AI text, not from a reviewed lesson
  transcript: string;
  attempt: 1 | 2;
  unclear: number;
  fallback: boolean; // show the text box and point to the topic chips
  notice: Notice | null;
  verdict: Verdict | null;
};

export type Event =
  | { type: "listen" }
  | { type: "answerListen" }
  | { type: "heard"; text: string }
  | { type: "asked"; result: AskResult }
  | { type: "card"; card: CardView }
  | { type: "explained" }
  | { type: "verdict"; verdict: Verdict }
  | { type: "speechError"; reason: SpeechFailure }
  | { type: "failed"; busy?: boolean };

export const MAX_UNCLEAR = 2;

export const initialState: State = {
  phase: "idle",
  card: null,
  suggestions: [],
  generated: null,
  transcript: "",
  attempt: 1,
  unclear: 0,
  fallback: false,
  notice: null,
  verdict: null,
};

function teaching(state: State, card: CardView): State {
  return { ...initialState, phase: "explaining", card, fallback: state.fallback, transcript: state.transcript };
}

/** Events that do not fit the current phase are ignored, so late async results are harmless. */
export function reducer(state: State, event: Event): State {
  switch (event.type) {
    case "listen":
      return { ...initialState, phase: "listening", fallback: state.fallback, unclear: state.unclear };
    case "answerListen":
      if (state.phase !== "asking") return state;
      return { ...state, phase: "answering", transcript: "", notice: null };
    case "heard":
      if (state.phase === "listening") {
        return { ...state, phase: "thinking", transcript: event.text, notice: null };
      }
      return state.phase === "answering" ? { ...state, transcript: event.text } : state;
    case "asked": {
      if (state.phase !== "thinking") return state;
      const { status, card, suggestions, generated = null, ai_failed } = event.result;
      if (status === "answer" && card) return teaching(state, card);
      const refused = status === "ambiguous" ? "did_you_mean" : "out_of_chapter";
      return {
        ...state,
        phase: "idle",
        card: null,
        suggestions,
        generated,
        unclear: 0,
        notice: generated ? null : ai_failed ? "ai_failed" : refused,
      };
    }
    case "card":
      return { ...teaching(state, event.card), transcript: "" };
    case "explained":
      return state.phase === "explaining" ? { ...state, phase: "asking" } : state;
    case "verdict": {
      if (state.phase !== "answering") return state;
      const { verdict } = event;
      if (verdict === "unclear") return unclear({ ...state, phase: "asking" });
      if (verdict === "retry") {
        return { ...state, phase: "asking", attempt: 2, unclear: 0, notice: null, verdict };
      }
      return { ...state, phase: "feedback", unclear: 0, notice: null, verdict };
    }
    case "speechError": {
      const phase = state.phase === "answering" ? "asking" : state.phase === "listening" ? "idle" : null;
      if (phase === null) return state;
      if (event.reason === "no-speech") return unclear({ ...state, phase });
      return { ...state, phase, fallback: true, notice: event.reason };
    }
    case "failed": {
      const phase = state.phase === "answering" ? "asking" : state.phase === "thinking" ? "idle" : state.phase;
      return { ...state, phase, notice: event.busy ? "busy" : "server" };
    }
  }
}

function unclear(state: State): State {
  const count = state.unclear + 1;
  return { ...state, unclear: count, fallback: state.fallback || count >= MAX_UNCLEAR, notice: "speak_up" };
}
