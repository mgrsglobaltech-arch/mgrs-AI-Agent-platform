# MGRS Platform — AI Lead Conversion

One engine for every industry: leads come in, the AI calls within 60 seconds, follows up on WhatsApp,
qualifies them, hands them to sales, and shows everything on one dashboard.
The full specification is in [`docs/MGRS_Product_Requirements_v1.pdf`](docs/MGRS_Product_Requirements_v1.pdf).

## Status

| Build week | Scope | Status |
|---|---|---|
| 1 | Accounts, workspaces, roles, database with per-client isolation, Playbook format + validator, presets, worker, CI | ✅ Done |
| 2–3 | Lead intake (form, CSV, webhook, Meta Lead Ads), duplicate handling, CRM screens | Next |
| 3–5 | Engine, OmniDimension voice calls, AI scoring and summaries | |
| 5–6 | WhatsApp (Meta Cloud API), AI chat, inbox | |
| 7–10 | Booking, notifications, dashboard, Playbook editor, launch hardening | |

## Run it on a computer

Needs Node.js 22 and PostgreSQL 16.

```bash
npm install
cp .env.example .env        # then fill in the three values
npm run db:migrate          # creates tables + row-level security
npm run dev                 # web app on http://localhost:3000
npm run worker              # background jobs (second terminal)
npm test                    # automated tests
```

## Deploy on Railway

1. New project → **Deploy from GitHub repo** → this repository.
2. Add a **PostgreSQL** database to the project.
3. On the app service, set variables:
   - `DATABASE_URL` = the Postgres `DATABASE_URL` (reference variable)
   - `APP_DB_PASSWORD` = a long random password
   - `APP_DATABASE_URL` = the same URL but with user `mgrs_app` and that password
4. The web service uses `railway.json` (builds, runs migrations, starts).
5. Add a second service from the same repo for the worker with start command `npm run start:worker` and the same variables.

## Rules for everyone working on this code

- **Never write industry-specific code.** Industries differ only by Playbook settings (`presets/*.json`).
  Something new = a general step type, field type, connector or setting.
- **All client data goes through `withWorkspace()`** (`src/db/client.ts`). Row-level security in the database
  blocks one client from ever seeing another's data; a test fails if a new table forgets it.
- **Every ticket names a requirement ID** from the PRD (e.g. `INT-08`) and meets its "done when" test.
- **Outside services only through `src/providers/`** interfaces, with a fake for tests.

## Code map

```
src/app/            screens and API routes (Next.js)
src/worker/         background jobs (pg-boss)
src/db/             schema, database client, row-level security
src/modules/        platform (auth), playbook (schema, validator, conditions), crm (pipelines)
src/providers/      VoiceProvider / MessagingProvider / LLMProvider interfaces + fakes
presets/            real-estate, clinic, hiring Playbooks
scripts/migrate.ts  migrations + row-level security
tests/              automated tests
```
