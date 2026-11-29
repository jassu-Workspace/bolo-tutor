import { useCallback, useEffect, useState } from "react";
import { api, type Pack } from "./api";
import { Learn } from "./Learn";
import { Onboarding } from "./Onboarding";
import { BOARDS, loadProfile, MEDIUMS, saveProfile, type Profile } from "./profile";
import { Quiz } from "./Quiz";

const TABS = [
  { id: "learn", label: "నేర్చుకోండి · Learn" },
  { id: "quiz", label: "క్విజ్ · Quiz" },
] as const;

function describe({ class_level, board, medium }: Profile): string {
  const boardName = BOARDS.find((b) => b.value === board)?.label;
  const language = MEDIUMS.find((m) => m.value === medium)?.label;
  return `Class ${class_level} · ${boardName} · ${language}`;
}

export function App() {
  const [pack, setPack] = useState<Pack | null>(null);
  const [failed, setFailed] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(() => loadProfile());
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("learn");

  const loadPack = useCallback(() => {
    setFailed(false);
    api.pack(new AbortController().signal).then(setPack, () => setFailed(true));
  }, []);
  useEffect(loadPack, [loadPack]);

  function save(next: Profile) {
    saveProfile(next);
    setProfile(next);
    setEditing(false);
  }

  const asking = !profile || editing;

  return (
    <main>
      <header>
        <h1>Bolo Tutor</h1>
        {!asking && (
          <p>
            {describe(profile)}{" "}
            <button type="button" className="link" onClick={() => setEditing(true)}>
              Change
            </button>
          </p>
        )}
      </header>

      {failed && (
        <div role="alert">
          <p>The app server did not answer.</p>
          <button type="button" onClick={loadPack}>
            Try again
          </button>
        </div>
      )}

      {asking ? (
        <Onboarding initial={profile} onDone={save} />
      ) : !pack ? (
        !failed && <p role="status">Loading…</p>
      ) : (
        <>
          <div className="tabs" role="group" aria-label="Sections">
            {TABS.map(({ id, label }) => (
              <button
                type="button"
                key={id}
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "learn" ? (
            <Learn pack={pack} profile={profile} />
          ) : (
            <Quiz pack={pack} profile={profile} />
          )}
        </>
      )}

      <footer>
        <p>
          {pack?.stt === "ready"
            ? "Your voice recording goes through this app's server to an AI provider, which turns it into text. If that fails, your browser's speech service is used. The server does not store it."
            : "Your voice goes to your browser's speech service. This app's server receives text only and does not store it."}{" "}
          Your class and weak topics stay in this browser.
          {pack?.ai === "ready" &&
            " Questions outside the reviewed lessons are sent, with your class and board, to an AI provider."}
          {pack?.tts === "ready" && " English AI text is sent to that provider to be read aloud."}
        </p>
      </footer>
    </main>
  );
}
