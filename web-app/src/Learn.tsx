import { useState } from "react";
import type { Pack } from "./api";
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
    english: "There is no reviewed lesson for that. Pick a topic below.",
  },
  speak_up: { phrase: "speak_up", english: "I did not catch that. Please say it again." },
  "no-speech": { phrase: "speak_up", english: "I did not hear anything." },
  unsupported: {
    english: "This browser has no Telugu speech recognition. Use Chrome, or type below.",
  },
  denied: { english: "Microphone access is blocked. Allow it in the address bar, or type below." },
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
      <button
        type="button"
        className={busy ? "mic busy" : "mic"}
        onClick={tutor.pressMic}
        disabled={busy}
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
            {note.phrase && <span lang="te">{pack.phrases[note.phrase]?.display} </span>}
            <span>{note.english}</span>
            {notice === "out_of_chapter" && pack.ai === "key not set" && (
              <span> AI answers for other topics: key not set.</span>
            )}
          </p>
        )}
      </div>

      {generated && (
        <section aria-labelledby="generated-title">
          <p className="badge">AI-generated. It can be wrong. Check with your textbook.</p>
          <h2 id="generated-title">{generated.title}</h2>
          <ol>
            {generated.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
          <p>{generated.example}</p>
        </section>
      )}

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
              {state.verdict === "correct" && pack.phrases.correct && (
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
        <TypeBox
          label={awaitingAnswer ? "Type your answer" : "Type your doubt"}
          disabled={phase === "thinking"}
          onSend={tutor.submitText}
        />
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

      <nav aria-label="Reviewed lessons">
        <h2>పాఠాలు · Reviewed lessons</h2>
        <p>{pack.chapter}</p>
        <div className="row">
          {topics.map((topic) => (
            <button type="button" key={topic.id} onClick={() => void tutor.pickCard(topic.id)}>
              {topic.title}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
