# Vaani Tutor: restructure, redesign, landing page, mobile app

Date: 2026-11-29. Deadline for the hackathon entry: 2026-11-30 23:59 IST.

## Intent

Present the project as a product: one repository with a clear server, website, mobile app and landing page. Keep the hackathon entry working at every commit.

## Decisions made by the user

| Topic | Decision |
|---|---|
| Name | Vaani Tutor. The repository URL stays `bolo-tutor` |
| Mobile | Capacitor 8, Android, built from the website's screens, native speech recognition |
| Landing page | Hand-built static page in `landing-page/` |
| Hosting | Website and landing page on Vercel (free), server on Render (free) |
| Git | Commit and push to `main` |
| Pitch deck | Later. It still says Bolo Tutor and "one container" |

## Layout

```
server/        FastAPI, lessons, audio, tests, scripts, Dockerfile
web-app/       React website, vercel.json
mobile/        Capacitor project, Android
landing-page/  static HTML and CSS, vercel.json
docs/  .github/  docker-compose.yml  render.yaml  .env.example  README.md  LICENSE  CLAUDE.md
```

## Approaches considered

- **One image for Compose, same Dockerfile for Render (chosen).** The Dockerfile builds from `server/`. Compose adds `web-app/` as a second build context, so one container still serves the site on port 3000. Render builds `server/` alone and serves the API only.
- Two Compose services (nginx and API). Mirrors production more closely, but changes the startup rule and the deck's claim for no user benefit.

## Rules that stay true

- `docker compose up` starts with no `.env` and no keys; port 3000 shows the app.
- Keys live only in server environment variables. Anything in `VITE_*` is public.
- The task is completed by speaking. Chips and typing are fallbacks.
- Describe only built features. Use only verified figures. No invented users or testimonials.

## Server hardening

CORS allow-list from `ALLOWED_ORIGINS` (no `*`, no credentials). Client address from the proxy for rate limits. Body size capped on the stream, not only on the header. HSTS behind HTTPS. Health check path for Render.

## Free plan limits (read 2026-11-29)

- Render free: sleeps after 15 idle minutes, about one minute to wake, 750 hours a month, no persistent disk; Render says not to use it for production. https://render.com/docs/free
- Vercel Hobby: 100 GB transfer a month; Hobby is for non-commercial use. https://vercel.com/docs/plans/hobby

So the website must show "starting the server" and retry. A paid product needs paid plans.

## Non-goals

iOS build, Play Store release, accounts, payments, new lessons or languages.
