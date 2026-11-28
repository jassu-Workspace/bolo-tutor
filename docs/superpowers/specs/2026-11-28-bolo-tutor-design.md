# Bolo Tutor: Round 2 design

Status: approved on 28 Nov 2026.

## Intent

A Telugu-speaking student asks a physics doubt by voice. Bolo Tutor speaks a short answer from one chapter. It then asks a check question and grades the spoken reply.

## Scope

- Chapter: **Class 9, Force and Laws of Motion** (10 to 12 concept cards, minimum 6).
- Correction to Round 1: it said Class 10. Current AP Class 10 Physical Science does not include this chapter.
- Goal: one voice loop that works on a judge's machine with no keys.
- Non-goals for Round 2: on-device speech recognition, offline use, accounts, a database, Redis, Celery, all subjects, free-form generated answers.
- Anti-goal: any deck claim that the code does not do.

## Rules this design obeys (portal FAQs, read 28 Nov 2026)

| Rule | Design answer |
|---|---|
| Users give input by voice | Tap the mic once, then speak |
| `docker compose up`, app on a mapped port | One service, `3000:8000` |
| Main screen without `.env` or keys | No `env_file`; every key is optional |
| Missing key shows "key not set" | Status shown for the optional LLM |
| `.env.example`, no real keys | Included |
| About 300+ own lines, written in the hackathon | New code, early commits |
| Deck is PDF, text only, 30 pages, 10 MB | Text-based slides |
| Video 3 minutes or less, public or unlisted | Live voice demo |
| Submit is final; unsubmitted drafts auto-submit | Draft holds only working links |

## Approaches

| | Approach | Gain | Cost | Decision |
|---|---|---|---|---|
| A | Browser speech recognition, pre-rendered Telugu audio, lexicon matching | No keys, small image, predictable demo | Chrome or Edge, needs internet, one chapter | **Chosen** |
| B | Full Round 1 spec: on-device Whisper, pgvector, Redis, Celery | Offline and private if finished | Too large for about 57 hours | Finale roadmap |
| C | Cloud speech and LLM APIs | Flexible answers | Core flow fails without keys | Rejected |

## Architecture

```
Browser (Chrome or Edge)                    One container (port 8000 -> 3000)
  mic -> Web Speech API (te-IN) --audio--> browser vendor speech service
        |  transcript text
        v
  React + TypeScript state machine  ---->  FastAPI
  <audio> plays clips               <----    /api/ask    lexicon match
  localStorage: weak concepts                /api/check  answer grading
                                             /audio/*    committed MP3 clips
                                             /           built web app
                                             optional: LLM picks a card id

Team laptop only: content JSON -> Piper (te_IN voice) -> ffmpeg -> MP3 clips
```

Loop: idle, listening, thinking, explaining, asking, answering, feedback, idle.

## Parts

- **Content pack** (`content/force-and-motion.json`): per card, aliases, three steps, one example, a check question, a hint, a solution. Fixed phrases live in the same file. Every spoken line has `display` (screen) and `speak` (Telugu script for the voice).
- **Matcher:** weighted alias hits on normalized text. Score 3 or more with one winner answers. A tie or weak score asks "did you mean" with two chips. Zero refuses. It never guesses.
- **Grader:** reads digits, Telugu digits, English and Telugu number words, and keywords.
- **Audio:** rendered ahead of time. The clip name is a hash of the spoken text. A test fails if a clip is missing. A missing clip shows text.
- **Revision:** wrong answers return after 1, 3 and 7 days. Browser storage only.
- **Optional LLM:** runs only when the matcher is unsure. It returns a known card id or "none". It never writes the answer.

## Edge cases

| Case | Behaviour |
|---|---|
| Browser has no speech recognition | Notice "Use Chrome or Edge", topic chips and a text box |
| Mic denied | Instructions, chips and text box |
| Silence | Replay the "I am listening" phrase |
| Two unclear tries | Show chips |
| Offline or speech service error | Say so on screen, offer chips |
| Out of chapter | Refuse and suggest topics |
| Autoplay blocked | Play button |
| Page opened over plain HTTP on another host | Mic is blocked; explain it |
| Transcript over 500 characters or unknown card id | Reject with 422 or 404 |

## Privacy and security

- The browser sends audio to its vendor's speech service. The deck and the app say so.
- Our server receives text only. It does not log or store transcripts.
- No accounts and no personal data. Users are children.
- With an LLM key set, the transcript also goes to that provider. The README says so.
- Input limits, a strict content security policy, and keys only in environment variables.

## Dependencies and risks (feeds the deck)

| Dependency | Risk | Fallback |
|---|---|---|
| Browser speech recognition | No service guarantee; Chrome's published on-device list lacks Telugu | Chips and typing now; a paid Indian-language speech API later |
| Piper voice (build tool only) | Mispronounces mixed words | Write Telugu script; use team recordings |
| Optional LLM | Cost, outage | Off by default; lexicon still answers |
| Content | Wrong explanation | Team review of every card |

Credit the `te_IN-padmavathi-medium` voice data (CC-BY-4.0) in the README. Write all content in your own words. Do not copy textbook text.

## Check before writing the deck

- Andhra Pradesh moved government schools toward English medium. Verify the current position. Proposed framing: students who think in Telugu, whatever the textbook language.
- Source every market number.
- Claim learning outcomes only from your own user test.

## Finale roadmap (not built)

On-device recognition, offline mode, more chapters, retrieval over a larger corpus, teacher view.
