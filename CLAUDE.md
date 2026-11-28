# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Current state

No code exists yet (28 Nov 2026), and the folder is not a git repository. No build, lint, or test commands exist. Add them here with the first scaffold, including how to run a single test. Document the architecture here once it exists.

## Project

Entry for the Scaler x Wispr Flow "India Runs on Voice" hackathon, Round 2.

- Deadline: 30 Nov 2026, 23:59 IST.
- Rules source: https://hackos.scaler.com/wispr/dashboard.html (the user signs in).

## Repository requirements

The submission fails if the code does not meet these.

- The GitHub repository is public. Keep personal data and real keys out of it.
- `docker compose up` starts the app. No template or stack is required.
- `docker-compose.yml` maps a port. That port shows the app, not a default server page.
- The main screen loads with no `.env` file and no secret keys. A feature that needs a key shows "key not set".
- A plain `env_file: .env` entry breaks startup when the file is absent. Omit it or set `required: false`.
- `.env.example` lists every environment variable with placeholder values.
- The team writes about 300 or more lines of its own code during the hackathon. A lightly changed starter template does not pass.
- Users complete the main task by speaking. One end-to-end flow is enough.

## Product direction

The user keeps the Round 1 idea, "Bolo Tutor", a voice-first Telugu study partner.

Design and plan (approved 28 Nov):

- `docs/superpowers/specs/2026-11-28-bolo-tutor-design.md`
- `docs/superpowers/plans/2026-11-28-bolo-tutor.md`
- `docs/superpowers/specs/2026-11-28-bolo-tutor-stack.md` (versions, parameters, submission fields)

GitHub Actions (`.github/workflows/gate.yml`) proves the Compose startup on every push.

The chapter is Class 9, Force and Laws of Motion. Round 1 said Class 10, which was wrong.

Core loop:

1. The student speaks a doubt.
2. The app speaks an answer taken from the chapter.
3. The app asks a check question, and the student answers by voice.

This loop must work without keys. A cloud model is an optional addition. Do not claim on-device speech processing unless the code does it.

## Other deliverables

- Demo video: YouTube, public or unlisted, 3 minutes maximum, showing the working product.
- Deck: PDF, 30 pages and 10 MB maximum. Only its text is read. It covers problem and solution, users and market size, dependencies with cost and availability risks, and the launch plan.
- The deck is checked against the code. Describe only built features as built.
- Live link: optional. It must match the repository and stay reachable during evaluation.

## Submission

Each team submits once. An unsubmitted draft is submitted automatically at the deadline. Leave the Submit action to the user.
