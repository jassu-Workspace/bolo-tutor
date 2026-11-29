# Bolo Tutor

A voice-first tutor for Class 9 and 10 students who think in Telugu. A student asks a doubt by voice, hears a short answer, and then answers questions by voice.

Entry for the Scaler x Wispr Flow "India Runs on Voice" hackathon, theme: inclusive education.

## Run

```bash
docker compose up --build
```

Open <http://localhost:3000> in **Chrome**. No `.env` file and no API keys are needed.

- Speech recognition needs an internet connection and a browser that supports Telugu (`te-IN`).
- The microphone works on `localhost` or over HTTPS only.
- Without a microphone, pick a topic or type. The lessons still play.

## What it does

First it asks the class, board and explanation language. It asks no name or phone number.

**Learn**

1. Tap the mic and ask, for example "న్యూటన్ రెండో నియమం అంటే ఏంటి".
2. For a reviewed lesson, the app plays three steps and an example in Telugu.
3. It asks a check question. A wrong answer gets one hint and one retry, then the solution.
4. Missed topics come back for revision after 1, 3 and 7 days.

**Quiz**

- A spoken quiz of 12 questions with a score and a list of topics to revise.
- With a key set, a multiple-choice quiz on any school subject and topic. Answer by voice.

## What needs a key

| Feature | No key | Key set |
|---|---|---|
| 12 reviewed physics lessons and the spoken quiz | yes | yes |
| Explaining other school topics | shows "key not set" | AI answer |
| Quiz on any subject and topic | shows "key not set" | AI quiz |
| Speech recognition | browser | AI transcription, with `STT_MODEL` |
| Reading English AI text aloud | browser voice | AI voice, with `TTS_MODEL` |
| Reading Telugu text aloud | voice inside the app | voice inside the app |

The reviewed lessons are Class 9, Force and Laws of Motion. They are pre-written, and their audio is generated ahead of time.

AI answers and AI quizzes are **not** checked against a textbook and can be wrong. The screen says so. Telugu AI text is read aloud by a voice inside the app, which needs no key. English AI text uses the AI voice or a browser voice.

## How it works

| Part | Role |
|---|---|
| Browser speech recognition | Turns Telugu speech into text |
| React and TypeScript (`web-app/`) | The voice loop and screen |
| FastAPI (`server/app/`) | Matches a doubt to a topic and grades the reply |
| `server/content/force-and-motion.json` | Lessons, questions, accepted answers |
| `server/app/ai.py`, `llm.py` | Optional AI answers and quizzes, schema-checked |
| `server/content/audio/` | Telugu clips, generated ahead of time |

Docker builds the web app and serves it, the API and the clips from one container.

Matching is a hand-written list of Telugu and English phrases per topic. It is predictable and refuses what it does not know. It also misses phrasings that are not in the list.

## Privacy

- Without `STT_MODEL`, the browser sends microphone audio to its vendor's speech service, and this app's server receives text only.
- With `STT_MODEL`, the recording goes through this app's server to the AI provider. If that fails, the browser's service is used.
- With `TTS_MODEL`, English AI text is sent to the provider to be read aloud.
- Telugu speech is generated inside the app. The text is not sent anywhere for that.
- The server does not store or log audio, questions or answers.
- With a key set, a question outside the reviewed lessons is sent to the AI provider, with the class, board and language.
- There are no accounts. The profile and weak topics are stored in the browser.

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

The app allows 10 AI requests a minute per address and 500 a day in total, 20 recordings a minute and 1000 a day, and 90 spoken replies a day.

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
- Code written during the hackathon with an AI coding assistant.

## Licence

GPL-3.0, because the app includes the Piper speech engine. See `LICENSE`.
