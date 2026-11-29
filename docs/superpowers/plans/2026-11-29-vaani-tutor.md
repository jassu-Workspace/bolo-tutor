# Vaani Tutor Implementation Plan

> **For agentic workers:** Execute task by task in this session (native execution). Steps use checkbox syntax.

**Goal:** Restructure the repository, harden the server for Render, redesign the website, add a landing page and an Android app, and rename to Vaani Tutor.

**Architecture:** `server/` is self-contained and deploys to Render. `web-app/` deploys to Vercel and calls the server through `VITE_API_BASE`. Compose builds one image with both. `mobile/` wraps the built website with Capacitor.

**Tech Stack:** Python 3.12, FastAPI, React 19, Vite 8, TypeScript, Capacitor 8.6.2, `@capgo/capacitor-speech-recognition` 8.5.0, `@fontsource-variable` 5.3.0.

**Spec:** `docs/superpowers/specs/2026-11-29-vaani-tutor-design.md`

## Global Constraints

- `docker compose up` works with no `.env`; port 3000 shows `<div id="root">`.
- Dependencies are pinned exactly and at least 14 days old.
- No inline scripts or styles; CSP stays strict. Fonts are self-hosted.
- Every push to `main` passes CI. Check with `gh run watch` before the next task.
- Never read or print `.env`.

## Review Focus

- Render asleep: the first request takes about a minute. The user sees progress, not an error.
- A cross-origin request from an unlisted site is refused by the browser.
- A body larger than the limit sent without `Content-Length` returns 413.
- A phone with no Telugu recognizer shows a clear message and still allows typing.
- A small phone (360 px) shows no horizontal scroll and 44 px touch targets.

---

### Task 1: Restructure

**Files:** `git mv` `backend/app`, `backend/tests`, `backend/*.txt|lock|ini`, `content`, `scripts`, `ruff.toml` into `server/`; `frontend` to `web-app`; `Dockerfile` to `server/Dockerfile`. Modify `docker-compose.yml`, `.dockerignore` files, `.gitignore`, `gate.yml`, `README.md`, `CLAUDE.md`.

**Interfaces:** `content.PACK_PATH = parents[1]/"content"/...`; `main.ROOT = parents[1]` (server); `main.WEB_DIR = ROOT.parent/"web-app"/"dist"`; container layout `/repo/server`, `/repo/web-app/dist`.

- [ ] Move files. Run `python -m pytest -q` in `server/`: all pass.
- [ ] Run `npm ci && npm run lint && npm run build && npm test` in `web-app/`: pass.
- [ ] Commit, push, `gh run watch`: green.

### Task 2: Harden the server

**Files:** `server/app/main.py`, `server/app/web.py` (new: origins, headers, body cap), `server/tests/test_web.py`, `render.yaml`, `.env.example`.

**Interfaces:** `allowed_origins(env) -> list[str]` (https origins, plus `http://localhost*`; rejects `*`). Env `ALLOWED_ORIGINS`.

- [ ] Tests first: listed origin gets `access-control-allow-origin`; unlisted gets none; `*` is ignored; oversized chunked body gets 413; HSTS only when `x-forwarded-proto: https`.
- [ ] Implement. Run uvicorn with `--proxy-headers --forwarded-allow-ips` from the env.
- [ ] Commit, push, CI green.

### Task 3: Website rename and redesign

**Files:** `web-app/src/*`, `web-app/index.html`, `web-app/vercel.json`, `web-app/public/`.

**Interfaces:** `config.API_BASE`; `apiUrl(path) -> string`; `api.pack` retries for 90 s and reports `waking`.

- [ ] Tests first: `apiUrl` joins base and path; pack retry reports waking then succeeds.
- [ ] Apply `modern-web-guidance`. Self-host Anek Latin, Anek Telugu, Bricolage Grotesque. New design tokens, gradients, spacing, focus and reduced-motion states.
- [ ] Verify in the browser at 360 px and desktop. Commit, push, CI green.

### Task 4: Landing page

**Files:** `landing-page/index.html`, `styles.css`, `assets/`, `vercel.json`, `README.md`.

- [ ] Static page, real screenshots, verified figures only. Verify at 360 px and desktop. Commit, push.

### Task 5: Mobile app

**Files:** `mobile/package.json`, `mobile/capacitor.config.ts`, `mobile/android/`, `web-app/src/native.ts`, `mobile/README.md`.

**Interfaces:** `nativeListen(lang, signal)` returns the same result type as the browser recognizer in `speech.ts`.

- [ ] Tests first for the native result mapping with a fake plugin.
- [ ] `npx cap add android`; `RECORD_AUDIO`; `gradlew assembleDebug` produces `app-debug.apk`.
- [ ] Commit, push, CI green.

### Task 6: Verify and report

- [ ] All tests, lint, builds. Run the server locally and complete one lesson. Update README and CLAUDE.md.
