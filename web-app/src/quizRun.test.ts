import { describe, expect, it } from "vitest";
import { initialQuiz, quizReducer, score, type QuizEvent, type QuizItem } from "./quizRun";

const items: QuizItem[] = [
  { key: "a", question: "first?", options: null },
  { key: "b", question: "second?", options: ["w", "x", "y", "z"] },
];

const run = (events: QuizEvent[], from = initialQuiz) => events.reduce(quizReducer, from);
const started: QuizEvent[] = [{ type: "load" }, { type: "start", items }];
const right: QuizEvent = { type: "graded", correct: true, answer: "x", why: "w" };
const wrong: QuizEvent = { type: "graded", correct: false, answer: "x", why: "w" };

describe("quiz run", () => {
  it("asks each question and counts the score", () => {
    let state = run(started);
    expect(state.phase).toBe("asking");
    state = run([{ type: "listen" }, { type: "check" }, right], state);
    expect(state.phase).toBe("reviewed");
    state = run([{ type: "next" }], state);
    expect([state.phase, state.index]).toEqual(["asking", 1]);
    state = run([{ type: "check" }, wrong, { type: "next" }], state);
    expect(state.phase).toBe("done");
    expect(score(state)).toEqual({ correct: 1, total: 2 });
    expect(state.results.map((result) => result.question)).toEqual(["first?", "second?"]);
  });

  it("keeps the question when the reply is unclear", () => {
    const state = run([...started, { type: "listen" }, { type: "check" }, { type: "unclear" }]);
    expect([state.phase, state.index, state.notice]).toEqual(["asking", 0, "unclear"]);
    expect(state.results).toEqual([]);
  });

  it("never counts one question twice", () => {
    const state = run([...started, { type: "check" }, right, right]);
    expect(state.results).toHaveLength(1);
  });

  it("returns to the question after a speech or server problem", () => {
    const state = run([...started, { type: "listen" }, { type: "problem", notice: "denied" }]);
    expect([state.phase, state.notice]).toEqual(["asking", "denied"]);
  });

  it("returns to setup when a quiz cannot be loaded", () => {
    const state = run([{ type: "load" }, { type: "problem", notice: "key not set" }]);
    expect([state.phase, state.notice]).toEqual(["setup", "key not set"]);
  });

  it("ignores late results after a reset", () => {
    const state = run([...started, { type: "reset" }, right, { type: "start", items }]);
    expect(state).toEqual(initialQuiz);
  });

  it("does not start an empty quiz", () => {
    expect(run([{ type: "load" }, { type: "start", items: [] }]).phase).toBe("setup");
  });
});
