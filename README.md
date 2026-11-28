# Bolo Tutor

A voice-first physics tutor for Telugu-speaking students. A student asks a doubt by voice, hears a short answer, and then answers a check question by voice.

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

1. Tap the mic and ask, for example "న్యూటన్ రెండో నియమం అంటే ఏంటి".
2. The app plays three short steps and one everyday example in Telugu.
3. It asks a check question. Answer by voice, for example "ఐదు".
4. A wrong answer gets one hint and one retry, then the solution.
5. Missed topics come back for revision after 1, 3 and 7 days.

The chapter is Class 9 Physics, Force and Laws of Motion, with 12 topics. A question outside the chapter is refused. All explanations are pre-written and their audio is generated ahead of time. The app does not generate answers.

## How it works

| Part | Role |
|---|---|
| Browser speech recognition | Turns Telugu speech into text |
| React and TypeScript (`frontend/`) | The voice loop and screen |
| FastAPI (`backend/app/`) | Matches a doubt to a topic and grades the reply |
| `content/force-and-motion.json` | Lessons, questions, accepted answers |
| `content/audio/` | Telugu clips, generated ahead of time |

Docker builds the web app and serves it, the API and the clips from one container.

Matching is a hand-written list of Telugu and English phrases per topic. It is predictable and refuses what it does not know. It also misses phrasings that are not in the list.

## Privacy

- The browser sends microphone audio to its vendor's speech service.
- This app's server receives text only. Its code does not log or store the text of a question or answer.
- There are no accounts. Weak topics are stored in the browser.

## Environment variables

None. See `.env.example`.

## Develop

```bash
uv venv --python 3.12
uv pip install -r backend/requirements-dev.txt
cd backend && python -m pytest -q
cd frontend && npm ci && npm run lint && npm run build && npm test
```

For live reload, run `uvicorn app.main:app --reload` in `backend/` and `npm run dev` in `frontend/`.

After changing lesson text, regenerate the clips with `python scripts/render_audio.py`. The script explains its setup. A test fails if a clip is missing.

## Credits

- Speech clips: [Piper](https://github.com/OHF-Voice/piper1-gpl) voice `te_IN-padmavathi-medium`, trained on [AI4Bharat IndicVoices](https://huggingface.co/datasets/ai4bharat/indicvoices_r) data (CC-BY-4.0).
- Code written during the hackathon with an AI coding assistant.
