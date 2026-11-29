<p align="center">
  <img src="docs/screenshots/hero.png" alt="Vaani Tutor on three phones: asking a doubt, reading a lesson and answering a quiz question">
</p>

<p align="center">
  <a href="https://github.com/jassu-Workspace/bolo-tutor/actions/workflows/gate.yml"><img src="https://github.com/jassu-Workspace/bolo-tutor/actions/workflows/gate.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/jassu-Workspace/bolo-tutor/releases/tag/v0.2.0"><img src="https://img.shields.io/badge/Android-test%20build-a21d5c" alt="Android test build"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-GPL--3.0-5b21b6" alt="Licence GPL-3.0"></a>
</p>

<h3 align="center">Ask your doubt. Hear it in Telugu. Answer out loud.</h3>

Vaani Tutor is a voice-first tutor for Class 9 and 10 students who think in Telugu. A student speaks a doubt the way they would say it to a friend, with English terms mixed in. The app answers in three short steps and an example, then asks a question and listens for the reply.

It is our entry for the Scaler x Wispr Flow "India Runs on Voice" hackathon, in the inclusive education theme. The project was first called Bolo Tutor.

**Live:** [Open the app](https://vaani-tutor.vercel.app) · [Product page](https://vaani-tutor-landing.vercel.app) · [API health](https://vaani-tutor-api-dlie.onrender.com/api/health)

The server runs on a free plan. After a quiet spell it takes about a minute to wake. It has no AI key, so the built-in lessons and quiz work and AI features show "key not set".

**Quick links:** [Run it](#run) · [Android app](#android-app) · [How it works](#how-it-works) · [What is not done](#what-is-not-done) · [Releases](https://github.com/jassu-Workspace/bolo-tutor/releases)

## Why voice

| Finding | Source |
|---|---|
| About 1 in 4 rural youth aged 14 to 18 could not fluently read a Class 2 level text in their regional language. | [ASER 2023](https://asercentre.org/wp-content/uploads/2022/12/ASER-2023_Main-findings-1.pdf), 28 rural districts |
| Class 9 students averaged 40% in science and 37% in mathematics. | [PARAKH 2024, as reported by The Federal](https://thefederal.com/category/education/parakh-2024-survey-learning-gaps-indian-school-students-196870) |
| 27% of school students took private coaching in the current school year. | [MoSPI education survey, 2025](https://pib.gov.in/PressReleasePage.aspx?PRID=2160863) |

Typing a physics doubt in Telugu on a phone is slow. Saying it is not.

## The loop

| 1. Say who you are | 2. Ask | 3. Listen |
|:---:|:---:|:---:|
| <img src="docs/screenshots/start.png" width="250" alt="Choosing class, board and language"> | <img src="docs/screenshots/learn.png" width="250" alt="The microphone button and the list of lessons"> | <img src="docs/screenshots/lesson.png" width="250" alt="A lesson in three steps with an example"> |
| Class, board and language. No name or phone number. | Tap once and speak, for example "న్యూటన్ రెండో నియమం అంటే ఏంటి". | Three steps and an example, spoken in Telugu and shown on screen. |

| 4. Answer | 5. Take the quiz | Light and dark |
|:---:|:---:|:---:|
| <img src="docs/screenshots/answer.png" width="250" alt="A correct answer marked in green"> | <img src="docs/screenshots/question.png" width="250" alt="A quiz question with a microphone button"> | <img src="docs/screenshots/quiz-dark.png" width="250" alt="The quiz setup screen in the dark theme"> |
| A wrong answer gets one hint and one retry, then the solution. | 12 spoken questions, a score and the topics to revise. | The app follows the device theme. |

Missed topics come back for revision after 1, 3 and 7 days.

<details>
<summary>On a laptop screen</summary>

<img src="docs/screenshots/desktop-dark.png" alt="A graded answer on a desktop screen in the dark theme">
</details>

## Run

```bash
docker compose up --build
```

Open <http://localhost:3000> in **Chrome**. No `.env` file and no API keys are needed.

You need Docker Compose [2.17](https://github.com/docker/compose/releases/v2.17.0) or later.

- Speech recognition needs an internet connection and a browser that supports Telugu (`te-IN`).
- The microphone works on `localhost` or over HTTPS only.
- Without a microphone, pick a topic or type. The lessons still play.

## What needs a key

| Feature | No key | Key set |
|---|---|---|
| 12 physics lessons and the spoken quiz | yes | yes |
| Explaining other school topics | shows "key not set" | AI answer |
| Quiz on any subject and topic | shows "key not set" | AI quiz |
| Speech recognition | browser or phone | AI transcription, with `STT_MODEL` |
| Reading English AI text aloud | browser voice | AI voice, with `TTS_MODEL` |
| Reading Telugu text aloud | voice inside the server | voice inside the server |

The built-in lessons cover Class 9, Force and Laws of Motion. They are written in advance, and their audio is generated ahead of time. **A physics teacher has not checked them yet.**

AI answers and AI quizzes are **not** checked against a textbook and can be wrong. The screen says so.

## How it works

```mermaid
flowchart LR
    S([Student]) -->|speaks| R[Speech recognition<br/>browser, phone or AI]
    R -->|text| M{Matches a<br/>built-in lesson?}
    M -->|yes| L[Lesson text and<br/>pre-made Telugu audio]
    M -->|no, key set| A[AI answer<br/>schema checked]
    M -->|no key| K[Says so and<br/>offers topics]
    L --> Q[Check question]
    A --> V[Telugu voice<br/>inside the server]
    Q -->|spoken reply| G[Grade, hint,<br/>revise later]
```

| Part | Role |
|---|---|
| Browser or phone speech recognition | Turns Telugu speech into text |
| `web-app/` (React 19, TypeScript, Vite) | The voice loop and screens |
| `server/app/` (FastAPI, Python 3.12) | Matches a doubt to a lesson and grades the reply |
| `server/content/force-and-motion.json` | Lessons, questions and accepted answers |
| `server/app/ai.py`, `llm.py` | Optional AI answers and quizzes |
| `server/app/telugu.py` | Telugu speech with Piper, inside the server |
| `mobile/` (Capacitor) | The same screens as an Android app |

Matching is a hand-written list of Telugu and English phrases per topic. It is predictable and refuses what it does not know. It also misses phrasings that are not in the list. A built-in lesson always wins over the model.

With Docker, one container builds the website and serves it, the API and the audio clips.

## Folders

| Folder | What it holds | Where it runs |
|---|---|---|
| [`server/`](server) | FastAPI app, lessons, Telugu audio, tests | Docker, Render |
| [`web-app/`](web-app) | React website | Docker, Vercel |
| [`mobile/`](mobile) | Android app made from the website | Android phones |
| [`landing-page/`](landing-page) | Static product page | Vercel |
| [`docs/`](docs) | Design notes, plans and screenshots | |

## API

| Method and path | Purpose |
|---|---|
| `GET /api/health` | Liveness check |
| `GET /api/pack` | Lesson list, phrases and which features are ready |
| `GET /api/cards/{card_id}` | One lesson |
| `POST /api/ask` | Match a doubt, or ask the model |
| `POST /api/check` | Grade a reply to a lesson question |
| `POST /api/quiz` | Make an AI quiz |
| `POST /api/quiz/answer` | Grade a quiz reply |
| `POST /api/transcribe` | Speech to text, when `STT_MODEL` is set |
| `POST /api/speak` | Text to speech |

## Safety and privacy

**Your voice**

- Without `STT_MODEL`, the browser or phone sends microphone audio to its speech service. This app's server receives text only.
- With `STT_MODEL`, the recording goes through this app's server to the AI provider. If that fails, the device's speech service is used.
- With `TTS_MODEL`, English AI text is sent to the provider to be read aloud.
- Telugu speech is generated inside the server. The text is not sent anywhere for that.
- The server does not store or log audio, questions or answers.
- With a key set, a question outside the built-in lessons is sent to the AI provider, with the class, board and language.
- There are no accounts. The profile and weak topics stay on the device.

**Hardening**

- Model output is treated as untrusted: it is schema checked and shown as plain text.
- Accepted answers, match phrases and AI quiz answer keys are held on the server.
- The model client follows no redirects, so the key cannot be forwarded to another host.
- Cross-origin calls are limited to an allow-list. Request bodies are size limited. Security headers are set.
- The server allows 10 AI requests a minute per address and 500 a day in total, 20 recordings a minute and 1000 a day, and 90 AI-voiced replies a day. Behind a proxy a caller can forge its address, so the daily totals are the real cap.

## Android app

Download the [test build](https://github.com/jassu-Workspace/bolo-tutor/releases/tag/v0.2.0). It talks to the hosted server, so it needs only an internet connection. It is a debug build, not a Play Store release.

To build your own against a hosted server, you need Node 24, JDK 21 and the Android SDK (platform 36). In PowerShell:

```powershell
npm ci --prefix web-app
npm ci --prefix mobile
$env:VITE_API_BASE = "https://vaani-tutor-api-dlie.onrender.com"
npm run apk --prefix mobile
```

The file is `mobile/out/vaani-tutor-debug.apk`. Telugu recognition depends on the phone's speech service.

To use a server on your computer instead, set `VITE_API_BASE` to `http://localhost:8000`. Start the server with `ALLOWED_ORIGINS=https://localhost`, then run `adb reverse tcp:8000 tcp:8000`.

## Deploy

| Part | Address |
|---|---|
| Website | <https://vaani-tutor.vercel.app> |
| Product page | <https://vaani-tutor-landing.vercel.app> |
| Server | <https://vaani-tutor-api-dlie.onrender.com> |

Pushes to `main` deploy all three. To host your own copy, go in this order: server, website, then app.

### 1. Server on Render

1. In Render, choose **New > Blueprint** and pick this repository. It reads `render.yaml`.
2. Set `ALLOWED_ORIGINS` to `https://localhost` (the Android app). Add your website address after step 2.
3. Leave the AI variables empty, or fill them in the Render dashboard. Never commit a key.
4. Note the service address, for example `https://your-service.onrender.com`.

Render's free plan [sleeps after 15 idle minutes](https://render.com/docs/free) and takes about a minute to wake. The website shows "Starting the server" and retries. Render advises against free services for production. The free plan has 512 MB of memory. Lessons, grading and Telugu speech worked on it on 29 November 2026. Generated Telugu speech is slow there: two sentences took 21 seconds.

### 2. Website on Vercel

1. Import the repository. Set **Root Directory** to `web-app`.
2. Add the variable `VITE_API_BASE` with your Render address. It is public.
3. Deploy. Then add the website address to `ALLOWED_ORIGINS` on Render, separated by a comma.

`web-app/vercel.json` allows API calls to the hosted server only. Replace that address with yours.

### 3. Landing page on Vercel

Import the repository again with **Root Directory** `landing-page`. Then point the `/app` redirect in `landing-page/vercel.json` at your website.

Vercel's [Hobby plan](https://vercel.com/docs/plans/hobby) is for non-commercial use.

## Environment variables

All optional. Copy `.env.example` to `.env`. The first three turn on AI features.

| Variable | Meaning |
|---|---|
| `LLM_BASE_URL` | Base URL of an OpenAI-compatible chat API |
| `LLM_API_KEY` | Its key |
| `LLM_MODEL` | Model name |
| `LLM_REASONING_EFFORT` | Optional, for reasoning models |
| `STT_MODEL` | Optional speech-to-text model on the same API |
| `TTS_MODEL` | Optional text-to-speech model on the same API. English only on Groq |
| `ALLOWED_ORIGINS` | Hosting only: other web addresses that may call the API |
| `VITE_API_BASE` | Website and app builds only: the server address |

Example for [Groq](https://console.groq.com/docs): base URL `https://api.groq.com/openai/v1`, model `openai/gpt-oss-120b`, effort `low`, speech-to-text `whisper-large-v3`, text-to-speech `canopylabs/orpheus-v1-english`. `python server/scripts/groq_smoke.py` makes one real call for each.

## Develop

```bash
uv venv --python 3.12
uv pip install -r server/requirements-dev.txt
cd server && python -m pytest -q
cd ../web-app && npm ci && npm run lint && npm run build && npm test
```

For live reload, run `uvicorn app.main:app --reload` in `server/` and `npm run dev` in `web-app/`.

On 29 November 2026 the server had 251 passing tests (2 skipped) and the website had 62. GitHub Actions runs the checks and starts Docker Compose on every push.

After changing lesson text, regenerate the clips with `python server/scripts/render_audio.py`. The script explains its setup. A test fails if a clip is missing.

## What is not done

- A physics teacher has not checked the lessons or their Telugu.
- No trial with students has been run.
- Only one chapter has built-in lessons.
- Telugu speech input has not been tested on a physical phone.
- The Android app is a debug build.
- AI answers do not cite a textbook.
- The hosted server has no AI key.
- Generated Telugu speech is slow on the free server.

## Credits

- Built by team Portgas D Ace.
- Speech clips: [Piper](https://github.com/OHF-Voice/piper1-gpl) voice `te_IN-padmavathi-medium`, trained on [AI4Bharat IndicVoices](https://huggingface.co/datasets/ai4bharat/indicvoices_r) data (CC-BY-4.0).
- The Docker build downloads that voice from a pinned revision and checks it. If the download fails, the app still starts and shows AI answers as text.
- Speech recognition in the Android app: [capacitor-speech-recognition](https://github.com/Cap-go/capacitor-speech-recognition) (MPL-2.0).
- Fonts: Anek Latin, Anek Telugu and Bricolage Grotesque (SIL Open Font License).
- Code written during the hackathon with an AI coding assistant.

## Licence

GPL-3.0, because the app includes the Piper speech engine. See [LICENSE](LICENSE).
