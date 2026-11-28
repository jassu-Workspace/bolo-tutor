import { describe, expect, it } from "vitest";
import { initialState, reducer, type CardView, type Event, type State } from "./tutor";

const line = { display: "x", clip: "0000000000000000" };
const card: CardView = {
  id: "second-law",
  title: "Second law",
  steps: [line, line, line],
  example: line,
  check: { question: line, hint: line, solution: line },
};

const run = (events: Event[], from: State = initialState) => events.reduce(reducer, from);

const answering: Event[] = [
  { type: "card", card },
  { type: "explained" },
  { type: "answerListen" },
];

describe("reducer", () => {
  it("walks the full loop", () => {
    let state = run([{ type: "listen" }]);
    expect(state.phase).toBe("listening");
    state = run([{ type: "heard", text: "second law" }], state);
    expect(state.phase).toBe("thinking");
    expect(state.transcript).toBe("second law");
    state = run([{ type: "asked", result: { status: "answer", card, suggestions: [] } }], state);
    expect(state.phase).toBe("explaining");
    state = run([{ type: "explained" }, { type: "answerListen" }], state);
    expect(state.phase).toBe("answering");
    state = run([{ type: "verdict", verdict: "correct" }], state);
    expect(state.phase).toBe("feedback");
    expect(state.verdict).toBe("correct");
  });

  it("returns to asking with attempt 2 after a wrong answer", () => {
    const state = run([...answering, { type: "verdict", verdict: "retry" }]);
    expect(state.phase).toBe("asking");
    expect(state.attempt).toBe(2);
  });

  it("goes to feedback on reveal", () => {
    const state = run([...answering, { type: "verdict", verdict: "reveal" }]);
    expect(state.phase).toBe("feedback");
  });

  it("opens the fallback when speech is unsupported", () => {
    const state = run([{ type: "listen" }, { type: "speechError", reason: "unsupported" }]);
    expect(state.phase).toBe("idle");
    expect(state.fallback).toBe(true);
    expect(state.notice).toBe("unsupported");
  });

  it("opens the fallback after two unclear replies and keeps the attempt", () => {
    const unclear: Event = { type: "verdict", verdict: "unclear" };
    const once = run([...answering, unclear]);
    expect(once.fallback).toBe(false);
    const twice = run([{ type: "answerListen" }, unclear], once);
    expect(twice.fallback).toBe(true);
    expect(twice.phase).toBe("asking");
    expect(twice.attempt).toBe(1);
  });

  it("counts silence as unclear", () => {
    const silent: Event[] = [{ type: "listen" }, { type: "speechError", reason: "no-speech" }];
    expect(run([...silent, ...silent]).fallback).toBe(true);
  });

  it("shows suggestions for an unsure match", () => {
    const suggestions = [{ id: "force", title: "Force" }];
    const state = run([
      { type: "listen" },
      { type: "heard", text: "force" },
      { type: "asked", result: { status: "ambiguous", card: null, suggestions } },
    ]);
    expect(state.phase).toBe("idle");
    expect(state.suggestions).toEqual(suggestions);
    expect(state.notice).toBe("did_you_mean");
  });

  it("refuses an out-of-chapter doubt", () => {
    const state = run([
      { type: "listen" },
      { type: "heard", text: "x" },
      { type: "asked", result: { status: "out_of_scope", card: null, suggestions: [] } },
    ]);
    expect(state.notice).toBe("out_of_chapter");
    expect(state.card).toBeNull();
  });

  it("shows a generated answer for a topic outside the lessons", () => {
    const generated = { title: "T", steps: ["a"], example: "e" };
    const result = { status: "generated" as const, card: null, suggestions: [], generated };
    const state = run([{ type: "listen" }, { type: "heard", text: "x" }, { type: "asked", result }]);
    expect(state.phase).toBe("idle");
    expect(state.generated).toEqual(generated);
    expect(state.notice).toBeNull();
    expect(run([{ type: "listen" }], state).generated).toBeNull();
  });

  it("says when the AI answer failed", () => {
    const result = { status: "out_of_scope" as const, card: null, suggestions: [], ai_failed: true };
    const state = run([{ type: "listen" }, { type: "heard", text: "x" }, { type: "asked", result }]);
    expect(state.notice).toBe("ai_failed");
  });

  it("ignores a late result after the student moved on", () => {
    const state = run([{ type: "asked", result: { status: "answer", card, suggestions: [] } }]);
    expect(state).toEqual(initialState);
  });

  it("recovers when the server fails", () => {
    const asking = run([...answering, { type: "failed" }]);
    expect(asking.phase).toBe("asking");
    const idle = run([{ type: "listen" }, { type: "heard", text: "x" }, { type: "failed" }]);
    expect(idle.phase).toBe("idle");
    expect(idle.notice).toBe("server");
  });
});
