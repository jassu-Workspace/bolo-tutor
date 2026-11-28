# Bolo Tutor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A voice-first Telugu physics tutor that passes the Round 2 checks and is submitted by 30 Nov, 21:00 IST.

**Architecture:** One container. FastAPI serves a built React app, two JSON endpoints and committed audio clips. The browser does speech recognition.

**Tech Stack:** Python 3.12, FastAPI, Pydantic, pytest. Vite, React, TypeScript strict, Vitest. Docker Compose. Piper and ffmpeg on a team laptop only.

**Spec:** `docs/superpowers/specs/2026-11-28-bolo-tutor-design.md`. Exact versions, parameters and submission fields: `docs/superpowers/specs/2026-11-28-bolo-tutor-stack.md`.

## Global Constraints

- `docker compose up` starts the app on `http://localhost:3000` with no `.env` and no keys.
- One service, ports `"3000:8000"`, no `env_file`.
- A missing key shows exactly `key not set`.
- `.env.example` lists every variable with placeholders.
- Transcripts: 1 to 500 characters. Never logged or stored by the server.
- All code is new. No copied textbook text. No personal data in the repo.
- Commit after each task, only with the user's agreement. The user clicks Submit.
- Develop with Wispr Flow: dictate prompts, README and deck.

## Review Focus

1. English terms arrive in Telugu script: they still match the right card (Task 3).
2. Out-of-chapter question: refusal, never the nearest card (Task 3).
3. Answers as words, either script, with units or working: graded correctly (Task 4).
4. Content edited without re-rendering audio: a test fails (Task 7).
5. No speech recognition or mic denied: the main screen still completes the loop (Task 6).

## Schedule (IST)

| By | Gate | Must be true |
|---|---|---|
| 28 Nov 18:00 | Approval | Design approved, repo agreed |
| 28 Nov 21:00 | G0 spikes | Voice sounds acceptable; 15 transcripts saved |
| 28 Nov 23:59 | Skeleton | Task 1 passes from a fresh clone |
| 29 Nov 14:00 | G1 loop | Speak, answer, check, grade works with 2 cards |
| 29 Nov 22:00 | G2 features | Tasks 2 to 9 done, cards frozen |
| 30 Nov 12:00 | Docs | README and deck draft done |
| 30 Nov 16:00 | Code freeze | Video recorded and uploaded by 18:00 |
| 30 Nov 20:00 | Draft | Fresh-clone test passed, links in draft |
| 30 Nov 21:00 | Submit | User submits; time remains to fix a rejection |

Owners: **A** app, **B** content and speech, **C** deck, video and user test.

Cut in this order if late: live link, optional LLM, revision, cards down to 6.

## Files

- `Dockerfile`, `docker-compose.yml`, `.env.example`, `.gitattributes`, `.dockerignore`, `.gitignore`, `README.md`
- `backend/app/{main,content,match,grade,llm}.py`, `backend/tests/`, `backend/requirements.txt`
- `frontend/src/{App.tsx,tutor.ts,speech.ts,audio.ts,api.ts,progress.ts}`
- `content/force-and-motion.json`, `content/audio/`, `content/fixtures/transcripts.json`
- `scripts/capture.html`, `scripts/render_audio.py`

---

### Task 0: Spikes (B, throwaway)

**Files:** Create `scripts/capture.html`

- [ ] Install `piper-tts` and ffmpeg on one laptop (needs user approval).
- [ ] Render three mixed sentences with `te_IN-padmavathi-medium`, Latin terms rewritten in Telugu script.
- [ ] A Telugu speaker listens. Pass: every term is understood. Fail: use team recordings with the same clip names.
- [ ] Build a page that records `te-IN` results and shows them as JSON. Serve it: `python -m http.server 5500 -d scripts`.
- [ ] Speak 15 doubts, 3 of them out of chapter. Save to `content/fixtures/transcripts.json` as `[{"transcript": "...", "expected": "second-law" | null}]`.
- [ ] Input gate, in Chrome: pass when the transcripts keep the physics terms. Fail: set recognition to `en-IN`, repeat the 15 doubts, and rely on Latin-script aliases. A paid speech API stays an optional extra, never the core path.
- [ ] Speak the 10 answer prompts. Save to `content/fixtures/answers.json`.
- [ ] Edge is not claimed anywhere. Add it only after 5 doubts work there.

### Task 1: Skeleton that passes the gate (A)

**Files:** Create the root files, `backend/app/main.py`, a minimal `frontend/`; Test `backend/tests/test_health.py`

**Produces:** `GET /api/health -> {"status": "ok", "llm": "ready" | "key not set"}`

- [ ] With the user's explicit approval: pause OneDrive sync for this folder or move it to a non-synced path, run `git init`, and create the public GitHub repository. Pushing publishes the code.
- [ ] Failing test `test_health_without_keys`: body equals `{"status": "ok", "llm": "key not set"}`.
- [ ] Implement the endpoint and serve the built app at `/`.
- [ ] Multi-stage `Dockerfile` (Node build, then `python:3.12-slim` running uvicorn on 8000). Pin versions with lockfiles.
- [ ] In a Python 3.12 venv, install FastAPI and pytest, run the health test, and add the test client named by any import error. Lock with `uv pip compile`.
- [ ] `.dockerignore` excludes `node_modules` and `dist`. If CI reports a missing Rolldown or Rollup native binding, regenerate the lockfile on Linux. Do not change code.
- [ ] CI runs `docker buildx imagetools inspect <image>@<digest>` for both images. Each must list amd64 and arm64, or pin that image by tag only.
- [ ] `.gitattributes`: `* text=auto eol=lf`; mark `*.mp3 binary`.
- [ ] Add `.github/workflows/gate.yml`, run on every push, with no `.env`: `docker compose build --no-cache`, `docker compose up -d`, retry `curl -f http://localhost:3000/api/health` for 60 seconds, `curl -f http://localhost:3000/`, `docker compose down`. A second job runs `ruff check`, `pytest`, `npx eslint .`, `npx tsc --noEmit`, `npx vitest run`.
- [ ] Commit, push with approval, and confirm both jobs pass. This is the fresh-clone proof, because the build laptop has no Docker.
- [ ] Where Docker exists, also run `docker compose up --build` and open `http://localhost:3000`.

### Task 2: Content pack (A schema, B content)

**Files:** Create `backend/app/content.py`, `content/force-and-motion.json`; Test `backend/tests/test_content.py`

**Produces:**
- `Line(display: str, speak: str)`, property `clip: str` = `sha256(speak utf-8).hexdigest()[:16]`
- `Alias(text: str, weight: int = 1)`
- `Check(question: Line, kind: Literal["number","keyword"], number: float | None, accept: list[str], hint: Line, solution: Line)`
- `Card(id, title: str, aliases: list[Alias], steps: list[Line] of length 3, example: Line, check: Check)`
- `Pack(chapter: str, phrases: dict[str, Line], cards: list[Card])`
- `load_pack(path: Path) -> Pack`, `spoken_lines(pack: Pack) -> list[Line]`
- Phrase keys: `listening`, `correct`, `speak_up`, `out_of_chapter`, `did_you_mean`, `try_again`

- [ ] Failing tests: `test_pack_loads` (ids unique, all phrase keys present); `test_number_check_requires_number` raises `ValidationError`.
- [ ] Implement. Write 2 cards: `second-law`, `inertia`.
- [ ] Run `python -m pytest -q` in `backend`. Commit.

### Task 3: Matcher (A)

**Files:** Create `backend/app/match.py`; Test `backend/tests/test_match.py`

**Produces:** `normalize(text: str) -> str`; `Match(status: Literal["answer","ambiguous","out_of_scope"], card_ids: list[str])`; `match(transcript: str, cards: list[Card]) -> Match`

- [ ] Failing tests:

```python
assert normalize("నియమం?") == "నియమం"
assert match("న్యూటన్ రెండో నియమం అంటే ఏంటి", cards).card_ids == ["second-law"]
assert match("Newton second law ante enti", cards).card_ids == ["second-law"]
assert match("కిరణజన్య సంయోగక్రియ అంటే ఏంటి", cards).status == "out_of_scope"
assert match("force", cards).status == "ambiguous"
```

- [ ] Add one parametrized test over fixtures whose `expected` card exists or is `null`. All fixtures apply after Task 8.
- [ ] Implement: NFC, lowercase, remove Unicode punctuation and symbols (keep combining marks), substring alias scoring. Best score 3+ and unique: answer. Tie or 1 to 2: ambiguous, at most 2 ids. 0: out of scope.
- [ ] Tune aliases until fixtures pass. Commit.

### Task 4: Grader (A)

**Files:** Create `backend/app/grade.py`; Test `backend/tests/test_grade.py`

**Produces:** `extract_numbers(text: str) -> list[float]`; `grade(check: Check, transcript: str, attempt: int) -> Literal["correct","retry","reveal","unclear"]`

- [ ] Failing tests (expected answer 5):

```python
for said in ["5", "five", "ఐదు", "అయిదు", "aidu", "ఫైవ్", "౫", "10 by 2 equals 5"]:
    assert grade(five, said, 1) == "correct"
assert grade(five, "20", 1) == "retry"
assert grade(five, "20", 2) == "reveal"
assert grade(five, "తెలీదు", 1) == "unclear"
```

- [ ] Implement: the last number spoken is the answer; 0 to 100 in words; keyword checks match any `accept` entry. A number check with no number, or an empty keyword reply, is `unclear`.
- [ ] Run tests. Commit.

### Task 5: API (A)

**Files:** Modify `backend/app/main.py`; Test `backend/tests/test_api.py`

**Produces:**
- `GET /api/pack -> {chapter, phrases, cards: [{id, title}]}`
- `GET /api/cards/{id} -> CardView`
- `POST /api/ask {transcript} -> {status, card: CardView | null, suggestions: [{id, title}]}`
- `POST /api/check {card_id, transcript, attempt: 1 | 2} -> {verdict}`
- `CardView = {id, title, steps, example, check: {question, hint, solution}}`; each line is `{display, clip}`
- `/audio/{clip}.mp3`

- [ ] Failing tests: known doubt returns `answer`; 501 characters returns 422; unknown card returns 404; response headers include `content-security-policy`.
- [ ] Implement. Run tests. Commit.

### Task 6: Voice screen (A)

**Files:** Create `frontend/src/*`; Test `frontend/src/tutor.test.ts`

**Produces:**
- `Phase = "idle"|"listening"|"thinking"|"explaining"|"asking"|"answering"|"feedback"`
- `reducer(state: State, event: Event): State`
- `listen(): Promise<{ok: true, text: string} | {ok: false, reason: "unsupported"|"denied"|"no-speech"|"network"}>`
- `play(clips: string[]): Promise<void>`

- [ ] Failing tests: `retry` verdict returns to `asking` with `attempt` 2; `reveal` goes to `feedback`; `unsupported` sets `fallback` true; two `unclear` results set `fallback` true.
- [ ] Implement one screen: large mic button, live transcript, answer text, replay, topic chips, text box, privacy note, optional LLM status. Targets 48 px, contrast WCAG AA.
- [ ] Verify in Chrome by voice. Verify in Firefox with chips. `npx vitest run`, `npm run build`. Commit.

### Task 7: Audio render (B)

**Files:** Create `scripts/render_audio.py`; Test `backend/tests/test_clips.py`

**Consumes:** `load_pack`, `spoken_lines`, `Line.clip`

- [ ] Failing test: every `spoken_lines(pack)` item has `content/audio/{clip}.mp3`.
- [ ] Implement: render only missing clips, mono 48 kbps MP3, delete unused clips.
- [ ] Run `python scripts/render_audio.py`, then tests. Listen to every clip. Commit.

### Task 8: Remaining cards (B)

- [ ] Add cards: force, balanced and unbalanced forces, first law, mass and inertia, momentum, F=ma numerical, third law, action and reaction, conservation of momentum.
- [ ] Add aliases in both scripts, from spoken tests.
- [ ] A second person checks each fact. Re-render, run tests. Commit.

### Task 9: Revision (A)

**Files:** Create `frontend/src/progress.ts`; Test `frontend/src/progress.test.ts`

**Produces:** `record(cardId: string, correct: boolean, day: number, storage?: Pick<Storage, "getItem" | "setItem">): void`; `due(day: number, storage?: Pick<Storage, "getItem" | "setItem">): string[]` with intervals 1, 3, 7. `storage` defaults to `localStorage`.

- [ ] Failing tests: wrong on day 0 is due on day 1; correct at each interval moves to 3, then 7, then leaves the list; corrupt storage returns `[]`.
- [ ] Implement and show a "Today's revision" button. Commit.

### Task 10: README and polish (A, C)

- [ ] README: run command, URL, Chrome or Edge note, privacy note, variables, voice credit, how Wispr Flow was used.
- [ ] `.env.example`: `LLM_API_KEY=`, `LLM_BASE_URL=`, `LLM_MODEL=`.
- [ ] Scan the repo for secrets and personal data. Commit.

### Task 11: Optional LLM (A, only if G2 is met early)

**Skipped on 28 Nov.** No feature uses a key, so the app has no LLM variables, health field or screen status.

**Files:** Create `backend/app/llm.py`; Test `backend/tests/test_llm.py`

**Produces:** `pick_card(transcript: str, ids: list[str]) -> str | None`

- [ ] Failing tests with a fake transport: unknown id returns `None`; timeout returns `None`; no key makes no request.
- [ ] Implement with a 4 second timeout. Call only when the match is not `answer`.
- [ ] If skipped: remove the LLM variables, the `llm` health field and its screen status, its test, and every deck and README mention.

### Task 12: Test, deck, video, submit (C, all)

- [ ] 29 Nov evening: 3 real students try it unaided. Record what failed.
- [ ] Deck (text PDF, about 9 pages): problem, solution, users and market size with sources, how it works, dependencies with cost and availability risks, launch plan, test results, roadmap.
- [ ] Check every deck sentence against the code.
- [ ] Video, 3 minutes or less: one correct loop, one wrong answer with hint, one refusal. Upload as unlisted. Open the link signed out.
- [ ] A teammate runs the fresh-clone test on another computer.
- [ ] Fill the draft from the submission table in the stack document. The user submits. Read the verification email.

### Task 13: Live link (A, last)

- [ ] Deploy the same container over HTTPS (needs user approval). Add the link only if the full loop works there and the host stays awake.
