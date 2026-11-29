import { useState } from "react";
import type { Pack } from "./api";
import { Icon } from "./Icon";
import type { Profile } from "./profile";
import { due, today } from "./progress";
import type { LineView, Notice, Phase } from "./tutor";
import { TypeBox } from "./TypeBox";
import { useTutor } from "./useTutor";

// Spoken notices take their Telugu text from the content pack. These add the English line.
const NOTICES: Record<Notice, { phrase?: string; english: string }> = {
  did_you_mean: { phrase: "did_you_mean", english: "Did you mean one of these?" },
  out_of_chapter: {
    phrase: "out_of_chapter",
    english: "There is no built-in lesson for that. Pick a topic below.",
  },
  speak_up: { phrase: "speak_up", english: "I did not catch that. Please say it again." },
  "no-speech": { phrase: "speak_up", english: "I did not hear anything." },
  unsupported: {
    english: "Telugu speech recognition is not available here. Use Chrome, or type below.",
  },
  denied: { english: "Microphone access is blocked. Allow it in settings, or type below." },
  insecure: { english: "The microphone needs localhost or HTTPS. You can type below." },
  network: { english: "The speech service is not reachable. Check the internet, or type below." },
  ai_failed: { phrase: "try_again", english: "The AI answer failed. Try again, or pick a topic." },
  busy: { english: "Too many AI questions at once. Wait one minute." },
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

export function Learn({ pack, profile }: { pack: Pack; profile: Profile }) {
  const tutor = useTutor(pack, profile);
  const { state, interim } = tutor;
  const [showTyping, setShowTyping] = useState(false);

  const { card, generated, phase, notice } = state;
  const busy = phase === "listening" || phase === "answering" || phase === "thinking";
  const awaitingAnswer = phase === "asking" || phase === "answering";
  const revision = due(today()).filter((id) => pack.cards.some((c) => c.id === id));
  const note = notice ? NOTICES[notice] : null;
  const showQuestion = card && (awaitingAnswer || phase === "feedback");
  const topics = state.suggestions.length > 0 ? state.suggestions : pack.cards;

  return (
    <>
      <section className={card || generated ? "hero compact" : "hero"}>
        {!card && !generated && (
          <>
            <h2 lang="te">మీ సందేహం ఏమిటి?</h2>
            <p>Ask in Telugu, mixed with English words.</p>
          </>
        )}
        <button
          type="button"
          className={busy ? "orb busy" : "orb"}
          onClick={tutor.pressMic}
          disabled={busy}
        >
          <span className="orb-core">
            <Icon name="mic" size={52} />
          </span>
          <span className="orb-label">{MIC_LABELS[phase]}</span>
        </button>
        {!card && !generated && (
          <p className="example" lang="te">
            “న్యూటన్ రెండో నియమం అంటే ఏంటి”
          </p>
        )}
      </section>

      <div role="status" aria-live="polite" className="feed">
        {busy && interim && <p className="bubble live">{interim}</p>}
        {!interim && state.transcript && (
          <p className="bubble">
            <span className="who">మీరు</span> <span lang="te">{state.transcript}</span>
          </p>
        )}
        {note && (
          <p className="notice">
            {note.phrase && <span lang="te">{pack.phrases[note.phrase]?.display} </span>}
            <span>{note.english}</span>
            {notice === "out_of_chapter" && pack.ai === "key not set" && (
              <span> AI answers for other topics: key not set.</span>
            )}
          </p>
        )}
      </div>

      {generated && (
        <section className="card lesson" aria-labelledby="generated-title">
          <p className="badge">AI-generated. It can be wrong. Check with your textbook.</p>
          <h2 id="generated-title">{generated.title}</h2>
          <ol className="steps">
            {generated.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
          <p className="example-box">{generated.example}</p>
        </section>
      )}

      {card && (
        <section className="card lesson" aria-labelledby="card-title">
          <h2 id="card-title">{card.title}</h2>
          <ol className="steps">
            {card.steps.map((step) => (
              <Line key={step.clip} line={step} as="li" />
            ))}
          </ol>
          <div className="example-box">
            <Line line={card.example} />
          </div>

          {showQuestion && (
            <div className={`question ${state.verdict ?? ""}`}>
              <h3>ప్రశ్న · Question</h3>
              <Line line={card.check.question} />
              {state.attempt === 2 && awaitingAnswer && <Line line={card.check.hint} />}
              {state.verdict === "correct" && pack.phrases.correct && (
                <Line line={pack.phrases.correct} />
              )}
              {state.verdict === "reveal" && <Line line={card.check.solution} />}
            </div>
          )}

          <div className="row">
            <button type="button" onClick={() => void tutor.pickCard(card.id)}>
              <Icon name="repeat" size={18} /> మళ్ళీ వినండి · Replay
            </button>
            {phase === "explaining" && (
              <button type="button" className="primary" onClick={tutor.goToQuestion}>
                ప్రశ్నకు వెళ్ళండి · Go to question <Icon name="arrow" size={18} />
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
        <TypeBox
          label={awaitingAnswer ? "Type your answer" : "Type your doubt"}
          disabled={phase === "thinking"}
          onSend={tutor.submitText}
        />
      ) : (
        <button type="button" className="link" onClick={() => setShowTyping(true)}>
          <Icon name="keyboard" size={18} /> Cannot speak right now? Type instead
        </button>
      )}

      {revision.length > 0 && (
        <button type="button" className="revision" onClick={() => void tutor.pickCard(revision[0]!)}>
          <span>ఈరోజు పునశ్చరణ · Today&apos;s revision</span>
          <span className="count">{revision.length}</span>
        </button>
      )}

      <nav className="topics" aria-label="Lessons">
        <h2>పాఠాలు · Lessons</h2>
        <p className="muted">{pack.chapter}</p>
        <ul>
          {topics.map((topic) => (
            <li key={topic.id}>
              <button type="button" onClick={() => void tutor.pickCard(topic.id)}>
                <span>{topic.title}</span>
                <Icon name="play" size={16} />
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
