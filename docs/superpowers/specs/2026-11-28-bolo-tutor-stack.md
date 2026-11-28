# Bolo Tutor: stack and parameters

Decided 28 Nov 2026. Versions come from npm, PyPI, Docker Hub and Hugging Face on that date. Nothing is installed or build-tested yet.

## Stack

| Layer | Choice | Version |
|---|---|---|
| Web build | Vite, `@vitejs/plugin-react` | 8.4.0, 6.3.0 |
| UI | `react`, `react-dom`, plain CSS | 19.3.1 |
| UI types | `@types/react`, `@types/react-dom` | 19.3.3, 19.3.0 |
| Language | TypeScript strict | 6.0.3 |
| Web tests | Vitest | 5.1.2 |
| Web lint | `eslint`, `@eslint/js`, `typescript-eslint` | 10.16.0, 10.0.1, 8.74.0 |
| Web lint plugins | `eslint-plugin-react-hooks`, `globals` | 7.1.1, 17.14.0 |
| API | FastAPI, Uvicorn, Pydantic | 0.165.0, 0.54.0, 2.14.4 |
| API tests and lint | pytest, httpx2, ruff | 9.2.0, 2.16.2, 0.17.6 |
| Audio tool (laptop only) | `piper-tts`, ffmpeg | 1.8.0, 8.1.1 |
| CI | `actions/checkout`, `setup-node`, `setup-python` | v7, v7, v7 |

TypeScript stays on 6.0.3 because `typescript-eslint` 8.74.0 requires a version below 6.1.0.

Unverified: `httpx2` as the client for FastAPI's `TestClient`. Task 1 confirms it and then locks versions.

Not used: Next.js, Tailwind, a database, Redis, Celery. One screen and fixed content do not need them.

## Container

| Item | Value |
|---|---|
| Build image | `node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5` |
| Run image | `python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016` |
| Service | one, named `app` |
| Ports | `"3000:8000"` |
| Start command | `uvicorn app.main:app --host 0.0.0.0 --port 8000` |
| Variables | `environment: LLM_API_KEY: ${LLM_API_KEY:-}`, same for the other two. No `env_file` |
| `.env.example` | `LLM_API_KEY=`, `LLM_BASE_URL=`, `LLM_MODEL=` (OpenAI-compatible, optional) |

Unverified: that each digest covers both amd64 and arm64. Task 1 checks this. If a digest fails, pin that image by tag.

## Voice

| Item | Value |
|---|---|
| Recognition language | `te-IN`; `en-IN` if the input gate fails |
| `continuous`, `interimResults`, `maxAlternatives` | `false`, `true`, `1` |
| Silence limit | 6 seconds |
| Unclear tries before chips | 2 |
| Voice | `te_IN-padmavathi-medium` |
| Voice repository revision | `613b6e5ad36ddca4e70e171957291483dc244d9f` |
| Model file | 63.5 MB, SHA-256 `414aa5960d91ceb6e45bbdf8c27fdc71af09f205130d7be4e99470f3c2cfa57d` |
| Speaking speed | `length_scale` 1.1, tune in Task 0 |
| Clips | MP3, mono, 48 kbps, 22050 Hz |
| Clip name | first 16 hex characters of SHA-256 of `speak` |
| One full answer | 40 seconds or less |

## Logic and limits

| Item | Value |
|---|---|
| Alias weight | 3 specific, 1 generic |
| Answer | score 3 or more, one winner |
| Ambiguous | score 1 to 2, or a tie; at most 2 suggestions |
| Refuse | score 0 |
| Transcript | 1 to 500 characters |
| Attempts per check | 2 |
| Number words | 0 to 100 |
| Revision days | 1, 3, 7 |
| Storage key | `bolo.progress.v1`; tests pass a fake storage object |
| LLM timeout | 4 seconds |
| Cards | 12 planned, 6 minimum |
| Screen | 48 px targets, 16 px text, WCAG AA |

## Security headers

```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: microphone=(self)
```

## Repository

- `github.com/jassu-Workspace/bolo-tutor`, public, branch `main`.

## Running the checks

- Use `uv venv --python 3.12`.
- A GitHub Actions workflow runs Docker Compose on a clean machine.

## Submission form (read from the portal, no draft started)

| Field | Value |
|---|---|
| This build is | An extension of my Round 1 idea |
| Project name | Bolo Tutor |
| Theme | Inclusive education |
| State | Andhra Pradesh (confirm where the team is based) |
| 1. Code on GitHub | repository URL |
| 2. YouTube demo | URL, 3 minutes or less |
| 3. Pitch deck | PDF, 10 MB and 30 pages maximum |
| 4. Live link | optional |

Checkboxes:

1. The GitHub project is public and starts without secret keys.
2. The YouTube demo is public or unlisted.
3. The pitch deck is a PDF.
4. The build instructions are read and followed. Read the requirements window to its end first.

Buttons are **Save draft** and **Submit build**. Keep every link public and working until 2 Dec. The organisers test each link. A saved draft auto-submits at the deadline, so save only working links. The user clicks Submit.
