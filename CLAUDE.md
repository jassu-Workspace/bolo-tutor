# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Vaani Tutor" (first called Bolo Tutor): a voice-first tutor for Class 9 and 10 students. Built-in Telugu lessons (not yet checked by a teacher) cover Class 9 Physics, Force and Laws of Motion; an optional model covers other topics. Entry for Scaler x Wispr Flow "India Runs on Voice", Round 2.

- Deadline: 30 Nov 2026, 23:59 IST.
- Rules source: https://hackos.scaler.com/wispr/dashboard.html (the user signs in).
- Design, plan and parameters: `docs/superpowers/`.
- Public repository: https://github.com/jassu-Workspace/bolo-tutor. The user approved commits to `main`.

## Commands

```bash
uv venv --python 3.12
uv pip install -r server/requirements-dev.txt
.venv/Scripts/ruff.exe check server

# in server/
python -m pytest -q
python -m pytest "tests/test_match.py::test_refuses_unrelated_question" -v

# in web-app/
npm ci
npm run lint
npm run build          # type check and bundle
npm test
npx vitest run src/tutor.test.ts -t "reveal"

# regenerate audio after any `speak` text change (setup in the script docstring)
python server/scripts/render_audio.py

# change backend dependencies
uv pip compile server/requirements.txt --universal --generate-hashes --python-version 3.12 -o server/requirements.lock
```

Docker was not installed on the first build laptop. `.github/workflows/gate.yml` runs the Compose startup and all checks on every push.

## Layout

- `server/`: all backend code, content, tests, scripts and the Dockerfile. It builds alone for Render (`render.yaml`).
- `web-app/`: the website. Compose passes it to the Dockerfile as a second build context. Vercel deploys it with `VITE_API_BASE`.
- `mobile/`: Capacitor Android project. `npm run apk` needs `VITE_API_BASE`.
- `landing-page/`: static HTML and CSS. No scripts. Every figure links to its source.

## Architecture

With Compose, one container: FastAPI serves the built website, the JSON API and the audio clips on container port 8000 (host 3000). `app/web.py` holds CORS (`ALLOWED_ORIGINS`), the body cap and response headers. Android speech is in `web-app/src/native.ts`.

- `server/content/force-and-motion.json` is the single source of lessons. `server/app/content.py` validates it at startup. Each line has `display` (screen) and `speak` (voice, Telugu script only, no Latin letters or digits).
- Clip file names are hashes of `speak`. `server/tests/test_clips.py` fails when clips and content differ.
- `match.py` scores alias phrases. An alias must start a word. Score 3 or more with one winner answers; otherwise it suggests or refuses.
- Optional AI: `llm.py` (OpenAI-compatible, stdlib, no redirects), `ai.py` (prompts and schemas), `limits.py`. Model output is untrusted: validate it and render plain text. A reviewed lesson always wins over the model. Tests inject `get_model`; never call a real one.
- Speech: `speech.py` (transcription and WAV speech on the same API and key). The web records with `recorder.ts` only when the pack says `stt` is ready, and falls back to the browser. Server voice is used for English only.
- Telugu speech: `telugu.py` runs Piper in the server (`/api/speak` with `lang=te`, no key). The model loads on first use, never at startup. `fetch_voice.py` downloads the pinned voice in the Docker build and must never fail it. Unit tests use a fake voice; CI proves the real one. The repo is GPL-3.0 for this reason.
- On Windows, if pytest fails cleaning its temp folder, add `--basetemp=<empty folder>`.
- `server/scripts/groq_smoke.py` spends real quota. Run it only when the user asks.
- `quiz.py` maps a spoken reply to an option and holds answer keys server-side.
- Web: `App.tsx` holds the pack and profile; `Learn.tsx` with `useTutor.ts`, `Quiz.tsx` with `useQuiz.ts`. `quizRun.ts` is the quiz reducer.
- `grade.py` grades numbers (digits and English or Telugu words; the last number counts) or keywords.
- Answers and aliases stay on the server. `CardView` in `main.py` is what the browser sees, mirrored by types in `web-app/src/tutor.ts`.
- `tutor.ts` is a pure reducer and ignores events that do not fit the phase. `useTutor.ts` does the async work and aborts the previous action on every new one.
- Static mounts in `main.py` stay after the API routes.
- The Content Security Policy forbids inline scripts and styles.

## Rules that must keep holding

- `docker compose up` starts the app with no `.env` file and no keys, and port 3000 shows the app. A plain `env_file: .env` entry breaks this.
- If a feature ever needs a variable, add it to `.env.example`, and show "key not set" without it.
- Users complete the main task by speaking. Chips and typing are fallbacks.
- The deck is checked against the code. Describe only built features. Browser speech recognition is not offline or on-device.
- Do not copy textbook text. Keep personal data out of the repository.
- The team submits once, and a saved draft auto-submits at the deadline. Leave Submit to the user.
