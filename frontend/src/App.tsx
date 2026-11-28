import { useState, type FormEvent } from "react";
import { due, today } from "./progress";
import type { LineView, Notice, Phase } from "./tutor";
import { useTutor } from "./useTutor";

// Spoken notices take their Telugu text from the content pack. These add the English line.
const NOTICES: Record<Notice, { phrase?: string; english: string }> = {
  did_you_mean: { phrase: "did_you_mean", english: "Did you mean one of these?" },
  out_of_chapter: {
    phrase: "out_of_chapter",
    english: "That is not in this chapter. Pick a topic below.",
  },
  speak_up: { phrase: "speak_up", english: "I did not catch that. Please say it again." },
  "no-speech": { phrase: "speak_up", english: "I did not hear anything." },
  unsupported: {
    english: "This browser has no Telugu speech recognition. Use Chrome, or type below.",
  },
  denied: { english: "Microphone access is blocked. Allow it in the address bar, or type below." },
  insecure: { english: "The microphone needs localhost or HTTPS. You can type below." },
  network: { english: "The speech service is not reachable. Check the internet, or type below." },
  server: { phrase: "try_again", english: "The app server did not answer. Try again." },
};

const MIC_LABELS: Record<Phase, string> = {
  idle: "సందేహం అడగండి · Ask",
  listening: "వింటున్నాను… · Listening",
  thinking: "ఆలోచిస్తున్నాను… · Thinking",
  explaining: "కొత్త సందేహం · New doubt",
  asking: "సమాధానం చెప్పండి · Answer",
  answering: "వింటున్నాను… · Listening",
  feedback: "ఇంకో సందేహం · Ask another",
};

function Line({ line, as: Tag = "p" }: { line: LineView; as?: "p" | "li" }) {
  return <Tag lang="te">{line.display}</Tag>;
}

export function App() {
  const tutor = useTutor();
  const { state, pack, interim } = tutor;
  const [typed, setTyped] = useState("");
  const [showTyping, setShowTyping] = useState(false);

  if (tutor.packFailed) {
    return (
      <main>
        <h1>Bolo Tutor</h1>
        <p role="alert">The app server did not answer.</p>
        <button type="button" onClick={tutor.loadPack}>
          Try again
        </button>
      </main>
    );
  }

  const { card, phase, notice } = state;
  const busy = phase === "listening" || phase === "answering" || phase === "thinking";
  const awaitingAnswer = phase === "asking" || phase === "answering";
  const revision = pack ? due(today()).filter((id) => pack.cards.some((c) => c.id === id)) : [];
  const note = notice ? NOTICES[notice] : null;
  const showQuestion = card && (awaitingAnswer || phase === "feedback");
  const topics = state.suggestions.length > 0 ? state.suggestions : (pack?.cards ?? []);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    tutor.submitText(text);
  }

  return (
    <main>
      <header>
        <h1>Bolo Tutor</h1>
        <p>{pack?.chapter ?? "Loading…"}</p>
      </header>

      <button
        type="button"
        className={busy ? "mic busy" : "mic"}
        onClick={tutor.pressMic}
        disabled={!pack || busy}
      >
        <span aria-hidden="true">🎤 </span>
        {MIC_LABELS[phase]}
      </button>

      <div role="status" aria-live="polite">
        {busy && interim && <p className="heard">{interim}</p>}
        {!interim && state.transcript && (
          <p className="heard">
            మీరు: <span lang="te">{state.transcript}</span>
          </p>
        )}
        {note && (
          <p className="notice">
            {note.phrase && pack?.phrases[note.phrase] && (
              <span lang="te">{pack.phrases[note.phrase]?.display} </span>
            )}
            <span>{note.english}</span>
          </p>
        )}
      </div>

      {card && (
        <section aria-labelledby="card-title">
          <h2 id="card-title">{card.title}</h2>
          <ol>
            {card.steps.map((step) => (
              <Line key={step.clip} line={step} as="li" />
            ))}
          </ol>
          <Line line={card.example} />

          {showQuestion && (
            <div className="question">
              <h3>ప్రశ్న · Question</h3>
              <Line line={card.check.question} />
              {state.attempt === 2 && awaitingAnswer && <Line line={card.check.hint} />}
              {state.verdict === "correct" && pack?.phrases.correct && (
                <Line line={pack.phrases.correct} />
              )}
              {state.verdict === "reveal" && <Line line={card.check.solution} />}
            </div>
          )}

          <div className="row">
            <button type="button" onClick={() => void tutor.pickCard(card.id)}>
              ▶ మళ్ళీ వినండి · Replay
            </button>
            {phase === "explaining" && (
              <button type="button" onClick={tutor.goToQuestion}>
                ప్రశ్నకు వెళ్ళండి · Go to question
              </button>
            )}
            {awaitingAnswer && (
              <button type="button" onClick={tutor.newDoubt}>
                కొత్త సందేహం · New doubt
              </button>
            )}
          </div>
        </section>
      )}

      {state.fallback || showTyping ? (
        <form onSubmit={onSubmit}>
          <label htmlFor="typed">{awaitingAnswer ? "Type your answer" : "Type your doubt"}</label>
          <div className="row">
            <input
              id="typed"
              value={typed}
              maxLength={500}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
            />
            <button type="submit" disabled={!pack || phase === "thinking"}>
              Send
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="link" onClick={() => setShowTyping(true)}>
          Cannot speak right now? Type instead
        </button>
      )}

      {revision.length > 0 && (
        <button type="button" onClick={() => void tutor.pickCard(revision[0]!)}>
          ఈరోజు పునశ్చరణ · Today&apos;s revision ({revision.length})
        </button>
      )}

      <nav aria-label="Topics">
        <h2>విషయాలు · Topics</h2>
        <div className="row">
          {topics.map((topic) => (
            <button type="button" key={topic.id} onClick={() => void tutor.pickCard(topic.id)}>
              {topic.title}
            </button>
          ))}
        </div>
      </nav>

      <footer>
        <p>
          Your voice goes to your browser&apos;s speech service. This app&apos;s server receives
          text only and does not store it. Weak topics stay in this browser.
        </p>
      </footer>
    </main>
  );
}
