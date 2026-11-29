import { useState, type FormEvent } from "react";
import type { Pack } from "./api";
import { Icon } from "./Icon";
import type { Profile } from "./profile";
import { score } from "./quizRun";
import { TypeBox } from "./TypeBox";
import { useQuiz } from "./useQuiz";

const SUBJECTS = [
  { value: "maths", label: "Mathematics" },
  { value: "physical-science", label: "Physical Science" },
  { value: "biology", label: "Biology" },
  { value: "social", label: "Social Studies" },
  { value: "english", label: "English" },
  { value: "telugu", label: "Telugu" },
];
const COUNTS = [3, 5, 10];
const LETTERS = ["A", "B", "C", "D"];

const NOTICES: Record<string, string> = {
  unclear: "I could not tell your answer. Say it again, for example “option B”.",
  "no-speech": "I did not hear anything. Tap the mic and try again.",
  denied: "Microphone access is blocked. Allow it in the address bar, or use the buttons.",
  unsupported: "This browser has no speech recognition. Use Chrome, or use the buttons.",
  insecure: "The microphone needs localhost or HTTPS.",
  network: "The speech service is not reachable. Check the internet.",
  server: "The app server did not answer. Try again.",
};

export function Quiz({ pack, profile }: { pack: Pack; profile: Profile }) {
  const quiz = useQuiz(pack, profile);
  const { state, interim } = quiz;
  const [subject, setSubject] = useState("physical-science");
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const ready = pack.ai === "ready";
  const item = state.items[state.index];
  const notice = state.notice && (NOTICES[state.notice] ?? state.notice);

  function startGenerated(event: FormEvent) {
    event.preventDefault();
    if (ready && topic.trim()) quiz.startGenerated(subject, topic.trim(), count);
  }

  if (state.phase === "setup" || state.phase === "loading") {
    const loading = state.phase === "loading";
    return (
      <div className="stack">
        {notice && (
          <p className="notice" role="alert">
            {notice}
          </p>
        )}
        {loading && <p role="status">క్విజ్ తయారవుతోంది… · Preparing the quiz…</p>}
        <section className="card feature">
          <h2>Spoken quiz · {pack.chapter}</h2>
          <p>
            {pack.cards.length} reviewed questions. Answer each one by voice. Works without keys.
          </p>
          <button
            type="button"
            className="primary large"
            disabled={loading}
            onClick={quiz.startLessons}
          >
            <Icon name="mic" /> క్విజ్ మొదలుపెట్టండి · Start
          </button>
        </section>
        <section className="card">
          <h2>Quiz on any subject and topic</h2>
          {!ready && <p className="notice">AI quiz: key not set.</p>}
          <form className="stack" onSubmit={startGenerated}>
            <label htmlFor="subject">Subject</label>
            <select id="subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
              {SUBJECTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <label htmlFor="topic">Topic</label>
            <input
              id="topic"
              value={topic}
              maxLength={200}
              placeholder="For example: acids and bases"
              onChange={(e) => setTopic(e.target.value)}
            />
            <label htmlFor="count">Number of questions</label>
            <select id="count" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {COUNTS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button type="submit" className="primary" disabled={!ready || loading || !topic.trim()}>
              Make my quiz
            </button>
          </form>
        </section>
      </div>
    );
  }

  if (state.phase === "done") {
    const { correct, total } = score(state);
    return (
      <section className="card result" aria-labelledby="score">
        <svg className="ring" width="140" height="140" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="50" className="ring-track" />
          <circle
            cx="60"
            cy="60"
            r="50"
            className="ring-value"
            strokeDasharray={`${total ? (correct / total) * 314.16 : 0} 314.16`}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <h2 id="score">
          ఫలితం · Result: {correct} / {total}
        </h2>
        <ol className="review">
          {state.results.map((result, index) => (
            <li key={index} className={result.correct ? "right" : "wrong"}>
              <p>
                <Icon name={result.correct ? "check" : "cross"} size={18} />{" "}
                {result.correct ? "Correct" : "Revise"}: {result.question}
              </p>
              {!result.correct && (
                <p>
                  Correct answer: {result.answer} {result.why && `— ${result.why}`}
                </p>
              )}
            </li>
          ))}
        </ol>
        <button type="button" className="primary" onClick={quiz.reset}>
          ఇంకో క్విజ్ · New quiz
        </button>
      </section>
    );
  }

  const reviewed = state.phase === "reviewed";
  const result = reviewed ? state.results.at(-1) : undefined;
  const waiting = state.phase === "listening" || state.phase === "checking";

  return (
    <div className="stack">
      <progress
        max={state.items.length}
        value={state.index + (reviewed ? 1 : 0)}
        aria-label="Quiz progress"
      />
      <section className="card question-card" aria-labelledby="question">
        {item?.options && (
          <p className="badge">AI-generated question. It can be wrong. Check with your textbook.</p>
        )}
        <p className="muted">
          Question {state.index + 1} of {state.items.length}
        </p>
        <h2 id="question">{item?.question}</h2>
        {item?.options && (
          <div className="options">
            {item.options.map((option, choice) => (
              <button
                type="button"
                className={
                  result?.answer === option ? "answer" : undefined
                }
                key={choice}
                disabled={reviewed || state.phase === "checking"}
                onClick={() => quiz.reply({ choice })}
              >
                {LETTERS[choice]}. {option}
              </button>
            ))}
          </div>
        )}
      </section>

      <div role="status" aria-live="polite">
        {state.phase === "listening" && interim && <p className="heard">{interim}</p>}
        {notice && <p className="notice">{notice}</p>}
        {result && (
          <p className={result.correct ? "verdict right" : "verdict wrong"}>
            <Icon name={result.correct ? "check" : "cross"} />{" "}
            {result.correct
              ? "బాగుంది! Correct."
              : `Correct answer: ${result.answer} ${result.why && `— ${result.why}`}`}
          </p>
        )}
      </div>

      {reviewed ? (
        <button type="button" className="primary large" onClick={quiz.next}>
          {state.index + 1 < state.items.length ? "తర్వాతి ప్రశ్న · Next" : "ఫలితం · See result"}
        </button>
      ) : (
        <>
          <button
            type="button"
            className={waiting ? "orb busy" : "orb"}
            disabled={state.phase === "checking"}
            onClick={quiz.pressMic}
          >
            <span className="orb-core">
              <Icon name="mic" size={44} />
            </span>
            <span className="orb-label">
              {waiting ? "వింటున్నాను… · Listening" : "సమాధానం చెప్పండి · Answer"}
            </span>
          </button>
          <TypeBox
            label="Or type your answer"
            disabled={state.phase === "checking"}
            onSend={(transcript) => quiz.reply({ transcript })}
          />
        </>
      )}

      <button type="button" className="link" onClick={quiz.reset}>
        Stop this quiz
      </button>
    </div>
  );
}
