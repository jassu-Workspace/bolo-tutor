# Vaani Tutor

A voice-first tutor for Class 9 and 10 students who think in Telugu. A student asks a doubt by voice, hears a short answer, and then answers questions by voice.

Entry for the Scaler x Wispr Flow "India Runs on Voice" hackathon, theme: inclusive education. The project was first called Bolo Tutor.

## Folders

| Folder | What it holds | Where it runs |
|---|---|---|
| `server/` | FastAPI app, lessons, Telugu audio, tests | Docker, Render |
| `web-app/` | React website | Docker, Vercel |
| `mobile/` | Android app (Capacitor) made from the website | Android phones |
| `landing-page/` | Static product page | Vercel |

## Run

```bash
docker compose up --build
```

Open <http://localhost:3000> in **Chrome**. No `.env` file and no API keys are needed.

Needs Docker Compose [2.17](https://github.com/docker/compose/releases/v2.17.0) or later, for `additional_contexts`.

- Speech recognition needs an internet connection and a browser that supports Telugu (`te-IN`).
- The microphone works on `localhost` or over HTTPS only.
- Without a microphone, pick a topic or type. The lessons still play.

## What it does

First it asks the class, board and explanation language. It asks no name or phone number.

**Learn**

1. Tap the mic and ask, for example "న్యూటన్ రెండో నియమం అంటే ఏంటి".
2. For a built-in lesson, the app plays three steps and an example in Telugu.
3. It asks a check question. A wrong answer gets one hint and one retry, then the solution.
4. Missed topics come back for revision after 1, 3 and 7 days.

**Quiz**

- A spoken quiz of 12 questions with a score and a list of topics to revise.
- With a key set, a multiple-choice quiz on any school subject and topic. Answer by voice.

## What needs a key

| Feature | No key | Key set |
|---|---|---|
| 12 physics lessons and the spoken quiz | yes | yes |
| Explaining other school topics | shows "key not set" | AI answer |
| Quiz on any subject and topic | shows "key not set" | AI quiz |
| Speech recognition | browser or phone | AI transcription, with `STT_MODEL` |
| Reading English AI text aloud | browser voice | AI voice, with `TTS_MODEL` |
| Reading Telugu text aloud | voice inside the server | voice inside the server |

The lessons cover Class 9, Force and Laws of Motion. They are written in advance, and their audio is generated ahead of time. A physics teacher has not checked them yet.

AI answers and AI quizzes are **not** checked against a textbook and can be wrong. The screen says so.

## How it works

| Part | Role |
|---|---|
| Browser or phone speech recognition | Turns Telugu speech into text |
| `web-app/` (React, TypeScript) | The voice loop and screens |
| `server/app/` (FastAPI) | Matches a doubt to a lesson and grades the reply |
| `server/content/force-and-motion.json` | Lessons, questions, accepted answers |
| `server/app/ai.py`, `llm.py` | Optional AI answers and quizzes, schema-checked |
| `server/app/telugu.py` | Telugu speech with Piper, inside the server |

Docker builds the website and serves it, the API and the clips from one container.

Matching is a hand-written list of Telugu and English phrases per topic. It is predictable and refuses what it does not know. It also misses phrasings that are not in the list.

## Deploy

Order matters: the server first, then the website, then the app.

### 1. Server on Render

1. In Render, choose **New > Blueprint** and pick this repository. It reads `render.yaml`.
2. Set `ALLOWED_ORIGINS` to `https://localhost` (the Android app). Add your website address after step 2.
3. Leave the AI variables empty, or fill them in the Render dashboard. Never commit a key.
4. Note the service address, for example `https://your-service.onrender.com`.

Render's free plan sleeps after 15 idle minutes and takes about a minute to wake. The website shows "Starting the server" and retries. Render advises against free services for production. The free plan has 512 MB of memory. This app has not been tested on it.

### 2. Website on Vercel

1. Import the repository. Set **Root Directory** to `web-app`.
2. Add the variable `VITE_API_BASE` with your Render address. It is public.
3. Deploy. Then add the website address to `ALLOWED_ORIGINS` on Render, separated by a comma.

`web-app/vercel.json` allows API calls to `*.onrender.com`. Replace that with your exact address.

### 3. Landing page on Vercel

Import the repository again with **Root Directory** `landing-page`. Then point the `/app` redirect in `landing-page/vercel.json` at your website.

Vercel's Hobby plan is for non-commercial use.

### 4. Android app

Needs Node 24, JDK 21 and the Android SDK (platform 36). In PowerShell:

```powershell
npm ci --prefix web-app
npm ci --prefix mobile
$env:VITE_API_BASE = "https://your-service.onrender.com"
npm run apk --prefix mobile
```

The file is `mobile/out/vaani-tutor-debug.apk`. It is a debug build for testing, not a Play Store release. Telugu recognition depends on the phone's speech service.

To use a server on your computer instead, set `VITE_API_BASE` to `http://localhost:8000`. Start the server with `ALLOWED_ORIGINS=https://localhost`, then run `adb reverse tcp:8000 tcp:8000`.

## Privacy

- Without `STT_MODEL`, the browser or phone sends microphone audio to its speech service, and this app's server receives text only.
- With `STT_MODEL`, the recording goes through this app's server to the AI provider. If that fails, the device's speech service is used.
- With `TTS_MODEL`, English AI text is sent to the provider to be read aloud.
- Telugu speech is generated inside the server. The text is not sent anywhere for that.
- The server does not store or log audio, questions or answers.
- With a key set, a question outside the built-in lessons is sent to the AI provider, with the class, board and language.
- There are no accounts. The profile and weak topics are stored on the device.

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

The server allows 10 AI requests a minute per address and 500 a day in total, 20 recordings a minute and 1000 a day, and 90 spoken replies a day. Behind a proxy a caller can forge its address, so the daily totals are the real cap.

Example for [Groq](https://console.groq.com/docs): base URL `https://api.groq.com/openai/v1`, model `openai/gpt-oss-120b`, effort `low`, speech-to-text `whisper-large-v3`, text-to-speech `canopylabs/orpheus-v1-english`. `python server/scripts/groq_smoke.py` makes one real call for each.

## Develop

```bash
uv venv --python 3.12
uv pip install -r server/requirements-dev.txt
cd server && python -m pytest -q
cd web-app && npm ci && npm run lint && npm run build && npm test
```

For live reload, run `uvicorn app.main:app --reload` in `server/` and `npm run dev` in `web-app/`.

After changing lesson text, regenerate the clips with `python server/scripts/render_audio.py`. The script explains its setup. A test fails if a clip is missing.

## Credits

- Speech clips: [Piper](https://github.com/OHF-Voice/piper1-gpl) voice `te_IN-padmavathi-medium`, trained on [AI4Bharat IndicVoices](https://huggingface.co/datasets/ai4bharat/indicvoices_r) data (CC-BY-4.0).
- The Docker build downloads that voice from a pinned revision and checks it. If the download fails, the app still starts and shows AI answers as text.
- Speech recognition in the Android app: [capacitor-speech-recognition](https://github.com/Cap-go/capacitor-speech-recognition) (MPL-2.0).
- Fonts: Anek Latin, Anek Telugu and Bricolage Grotesque (SIL Open Font License).
- Code written during the hackathon with an AI coding assistant.

## Licence

GPL-3.0, because the app includes the Piper speech engine. See `LICENSE`.
