# Bolo Tutor: Class 9 and 10 expansion

Requested on 28 Nov 2026. Extends `2026-11-28-bolo-tutor-design.md`.

## Request

Serve all Class 9 and 10 students. Ask their details first. Explain any topic. Add a quiz section by subject and topic, with results.

## Constraint

Open topics need a generative model, and a model needs a key. The portal rules require a start without keys. So:

| Feature | No key | With a key |
|---|---|---|
| Profile | yes | yes |
| Reviewed lessons (Force and Laws of Motion) | spoken | spoken |
| Any other topic | "key not set" and topic chips | AI text answer, labelled |
| Physics quiz (12 questions) | spoken, with score | same |
| Quiz on any subject and topic | "key not set" | AI multiple choice, answered by voice |

## Decisions

- Classes 9 and 10 have no streams. Ask class, board (AP SSC, TS SSC, CBSE, other) and medium (Telugu, English). Never ask for a name, school or phone number. Store in the browser.
- A reviewed lesson always wins over an AI answer. A tie between lessons offers those lessons. A single weak match goes to the model.
- Speech recognition follows the medium: `te-IN` or `en-IN`.
- With `STT_MODEL`, the app records and the server transcribes. With `TTS_MODEL`, English AI text is spoken by the server. Telugu AI text is spoken by Piper inside the server, with no key, because Groq has no Telugu voice.
- Placeholder values from `.env.example` count as no key.
- AI client: OpenAI-compatible chat endpoint, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`. Standard library only. Redirects are refused so the key cannot follow them.
- Model output is untrusted: schema-validated, length-capped, shown as plain text. No tools.
- Quiz answer keys stay on the server, in memory, for 30 minutes, 200 quizzes at most.
- Limits: 10 AI requests per minute per address, 500 per day in total.
- Generated text is spoken by a server voice when one is ready, else by a browser voice.

## Not true any more, and to be stated openly

- AI answers are **not** grounded in the textbook and can be wrong. Round 1 promised "never hallucinate".
- With a key set, the question text goes to the AI provider.

## Tasks

1. Record recognition confidence in the capture page.
2. `llm.py`, `ai.py`, `limits.py` with tests. No key means no network call.
3. `quiz.py` spoken-choice grading and store, with tests.
4. API: profile on `/api/ask`, `generated` status, `/api/quiz`, `/api/quiz/answer`.
5. Web: onboarding, Learn and Quiz tabs, result screen.
6. README, CLAUDE.md, `.env.example`, Compose variables.

Cut first if late: generated quizzes, then English medium.
