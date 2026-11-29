import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { api, type Pack } from "./api";
import { Icon, Logo } from "./Icon";
import { Learn } from "./Learn";
import { Onboarding } from "./Onboarding";
import { BOARDS, loadProfile, saveProfile, type Profile } from "./profile";
import { Quiz } from "./Quiz";
import { untilAwake } from "./server";

const TABS = [
  { id: "learn", icon: "book", label: "నేర్చుకోండి", english: "Learn" },
  { id: "quiz", icon: "quiz", label: "క్విజ్", english: "Quiz" },
] as const;

type Link = "connecting" | "waking" | "failed";

function describe({ class_level, board, medium }: Profile): string {
  const boardName = BOARDS.find((b) => b.value === board)?.label.replace(" (SSC)", "");
  const language = medium === "te" ? "తెలుగు" : "English";
  return `Class ${class_level} · ${boardName} · ${language}`;
}

export function App() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [link, setLink] = useState<Link>("connecting");
  const [attempt, setAttempt] = useState(0);
  const [profile, setProfile] = useState<Profile | null>(() => loadProfile());
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("learn");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    untilAwake(() => api.pack(signal), { signal, onWaking: () => setLink("waking") }).then(
      setPack,
      () => {
        if (!signal.aborted) setLink("failed");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setLink("connecting");
    setAttempt((n) => n + 1);
  }, []);

  function save(next: Profile) {
    saveProfile(next);
    setProfile(next);
    setEditing(false);
  }

  function show(next: (typeof TABS)[number]["id"]) {
    // A short cross-fade where the browser supports it. Elsewhere the view changes at once.
    if (!document.startViewTransition) return setTab(next);
    document.startViewTransition(() => flushSync(() => setTab(next)));
  }

  const asking = !profile || editing;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div>
            <h1>Vaani Tutor</h1>
            <p lang="te">వాణి · మీ భాషలో నేర్చుకోండి</p>
          </div>
        </div>
        {!asking && (
          <button type="button" className="chip" onClick={() => setEditing(true)}>
            <span>{describe(profile)}</span>
            <span className="chip-action">Change</span>
          </button>
        )}
      </header>

      <main>
        {link === "failed" && !pack && (
          <div className="card state" role="alert">
            <h2>The app server did not answer.</h2>
            <p>Check the internet connection, then try again.</p>
            <button type="button" className="primary" onClick={retry}>
              Try again
            </button>
          </div>
        )}

        {asking ? (
          <Onboarding initial={profile} onDone={save} />
        ) : !pack ? (
          link !== "failed" && (
            <div className="card state" role="status">
              <span className="loader" aria-hidden="true" />
              <h2>{link === "waking" ? "Starting the server…" : "Loading…"}</h2>
              {link === "waking" && (
                <p>A free server sleeps when nobody uses it. This can take about a minute.</p>
              )}
            </div>
          )
        ) : (
          <div className="view">
            {tab === "learn" ? (
              <Learn pack={pack} profile={profile} />
            ) : (
              <Quiz pack={pack} profile={profile} />
            )}
          </div>
        )}
      </main>

      <footer className="privacy">
        <p>
          {pack?.stt === "ready"
            ? "Your voice recording goes through this app's server to an AI provider, which turns it into text. If that fails, your device's speech service is used. The server does not store it."
            : "Your voice goes to your device's speech service. This app's server receives text only and does not store it."}{" "}
          Your class and weak topics stay on this device.
          {pack?.ai === "ready" &&
            " Questions outside the reviewed lessons are sent, with your class and board, to an AI provider."}
          {pack?.tts === "ready" && " English AI text is sent to that provider to be read aloud."}
        </p>
      </footer>

      {!asking && pack && (
        <nav className="tabbar" aria-label="Sections">
          {TABS.map(({ id, icon, label, english }) => (
            <button type="button" key={id} aria-pressed={tab === id} onClick={() => show(id)}>
              <Icon name={icon} />
              <span lang="te">{label}</span>
              <small>{english}</small>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
