# MATCH backend

> **Catatan:** bagian "Run it" di bawah ditulis untuk backend yang berdiri sendiri. Di folder gabungan ini, jalankan semuanya dari root (`npm install`, `npm run setup`, `npm run seed`, `npm run dev`); lihat `README.md` di root. Bagian endpoint dan aturan di bawahnya tetap berlaku.

REST API for MATCH (Merge, Analyze, Track, Count down, Help close gaps) — modules **M1–M8** of *Kontrak Antar Modul MATCH*.
Node 22 · TypeScript · Fastify · PostgreSQL (plain `pg`, works on Supabase) · Resend for e-mail.

The API is a separate service. The Next.js app reaches it through `NEXT_PUBLIC_API_BASE_URL` and already speaks the
`/auth/*` and `/contributors/*` endpoints below (cookie session, `Idempotency-Key` on POST, status codes 401/403/409/410/429).

## Run it

```bash
npm install
cp .env.example .env          # fill DATABASE_URL, COOKIE_SECRET, CRON_SECRET, WEB_ORIGINS, WEB_BASE_URL
set -a; . ./.env; set +a
ADMIN_EMAIL=you@itb.ac.id ADMIN_PASSWORD='a-long-password' SEED_DEMO=1 npm run seed   # migrates, seeds document types, admin, fictional demo items
npm run dev                   # http://127.0.0.1:4000   (migrations also run on start)
npm test                      # needs a Postgres: TEST_DATABASE_URL=postgres://user@host:5432/match_test (its public schema is wiped!)
```

Frontend `.env`: `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:4000` (origin only, as `api-client.ts` requires).
Without `RESEND_API_KEY`, e-mails (verification links, reminders) are printed in the server log.

## Reminders (M7)

`runDailyReminders()` can be triggered three ways — pick one scheduler:
* **HTTP**: `GET` or `POST /internal/jobs/daily-reminders` with `Authorization: Bearer $CRON_SECRET` (Vercel Cron sends exactly this; Supabase `pg_cron` + `pg_net` can call it too).
* **Command**: `npm run reminders` (cron job on Render/Railway/Fly).

Rules: saved items (not `submitted`) due in 7, 3 or 1 day, whose student respects that day in their reminder settings, that are **not ready**
(checklist incomplete or a requirement still unknown) and not hopeless (`not_eligible` is skipped). Idempotent through `reminder_log`
(unique `(saved_application_id, days_before)`); if the e-mail fails the claim is released so the next run retries. Each reminder also creates an in-app notification.
Days are counted on calendar dates in `Asia/Jakarta`.

## Endpoints

All bodies are JSON. Errors: `{ "error": { "code", "message", "details?" } }`. "Student" = role `student`, "Staff" = `contributor` or `admin`.

| Module | Endpoint | Who | Contract # |
|---|---|---|---|
| M1 | `POST /auth/sign-up` · `/auth/verify-email` · `/auth/resend-verification` · `/auth/sign-in` · `/auth/sign-out` · `/auth/forgot-password` · `/auth/reset-password` · `/auth/activate-contributor` | public | – |
| M1 | `GET /auth/session` → `{userId, role}` | any | 2 |
| M1 | `POST /contributors/access-requests`, `GET /contributors/access-request` (browser cookie) | public | – |
| M1 | `GET/PUT /me/profile`, `GET /me/settings`, `PUT /me/reminders`, `PUT /me/notes`, `DELETE /me` | student (`DELETE /me`: any) | 1 |
| M2 | `GET /opportunities?type&lifecycle&q`, `GET /opportunities/:id`, `GET /document-types` | any signed in (published only) | 4, 3, 8 |
| M3 | `GET /opportunities/:id/eligibility` → `{overall, results[]}` (read-only) | student | 5 |
| M3/M5 | `GET /opportunities/:id/readiness` → percent, `ready`, eligibility, checklist | student | – |
| M4 | `GET /me/saved` (items + clashes), `POST /me/saved {opportunityId}` (201 new / 200 existing), `PATCH /me/saved/:id {status,note,teamSize}`, `DELETE /me/saved/:id` | student | 6, 7 |
| M5 | `GET /me/documents`, `PUT /me/documents/:documentTypeId {isReady}`, `GET /me/saved/:id/checklist`, `GET /opportunities/:id/checklist` | student | 9, 10 |
| M6 | `GET /me/clashes` → `[{a, b, gapDays, suggestFirst, first, second}]` | student | 11 |
| M7 | `GET/POST /internal/jobs/daily-reminders`, `GET /me/notifications`, `POST /me/notifications/:id/read`, `POST /me/notifications/read-all` | cron secret / student | 12 |
| M8 | `GET/POST /contributor/opportunities`, `GET/PUT/DELETE /contributor/opportunities/:id`, `POST …/:id/publish`, `…/confirm`, `…/unpublish` | staff (own items; admin all) | 13 |
| M8 | `POST /contributor/suggest-fields {announcementText}` — Gemini draft, 503 when `GEMINI_API_KEY` is empty | staff | 14 |
| – | `GET /admin/contributor-requests`, `POST …/:id/approve`, `POST …/:id/reject` | admin | – |

Requirement `value` shapes (decision #1: operator inside `value`):
`gpa {op: >= > <= <, val}` · `semester {op:"between",min,max}` or `{op: >= <=, val}` · `faculty {op:"in", val:[…]}` · `enrollment {op:"=", val:"active|on_leave|graduated"}` ·
`income {op:"<=|<", val: rupiah | "3m-5m"…}` · `team_size {op:"between",min,max}` · `free_text {}` (needs `originalText`, always `unknown`).

## What the code guarantees (checked by `npm test`, 59 tests)

* Rule engine is pure; `met`/`not_met` only when the profile proves it, otherwise `unknown` (GPA range straddling the limit, empty field, free text, malformed data). `eligible` only if nothing is `not_met` **and** nothing is `unknown`; any `not_met` → `not_eligible`.
* Drafts are invisible to students; publishing needs an official `https` source link (checked in the API **and** by a DB constraint), and stamps `confirmed_by` / `last_confirmed_at`.
* One `student_documents` flag ticks every checklist needing that document; only the flag is stored, never a file. Progress is computed, not stored.
* Clash = deadlines ≤ `clash_window_days` apart (default 3); suggests the item with more required documents left; `submitted`, closed and result items are excluded.
* Every query on student data is scoped to the session user; someone else's item looks like "not found". There is no RLS because the API connects with one DB role — if you also expose these tables through the Supabase Data API, add RLS policies.
* Sessions: random token in an `HttpOnly` cookie (`SameSite=None; Secure` in production), only its SHA-256 is stored. Passwords: scrypt. One-time tokens (verify / reset / activate) are hashed, single-use and expire. Password reset signs out every device.
* CSRF: unsafe methods from a browser `Origin` not in `WEB_ORIGINS` get 403. Sign-in, sign-up and mail endpoints are rate limited (in-memory — use a shared store if you run more than one instance).
* `Idempotency-Key` on POST replays the stored 2xx response; reusing a key with another body → 422. (Not applied to sign-in.)

## Decisions to confirm with Marvel and Bayu

The workbook says schema changes need both approvals. Everything below is marked `[ADDED]` in `migrations/001_init.sql`.

1. **Operator inside `value`** — adopted as proposed in "Perlu Diputuskan" #1.
2. **Team size** — the sheet says "always unknown for now", but the frontend already lets students enter a team size, so I added `saved_applications.team_size`. `team_size` is evaluated when set and `unknown` otherwise. If you prefer the original rule, drop the column and make the evaluator return `unknown`.
3. **Form ownership (#3)** — implemented as: Bayu's form calls `/contributor/*`; schema validation lives in `requirements.ts` / `contributor.ts` (Marvel).
4. Extra columns the frontend needs: `opportunities.organizer, description, poster_url, listing_type` (recipient announcements), `document_types.slug` (stable key such as `studentCard`), `profiles.full_name, study_program, entry_year, remind_7/3/1, notes`, tables `notifications`, `sessions`, `auth_tokens`, `contributor_requests`, `idempotency_keys`.
5. **"Not ready" for reminders** = checklist incomplete or requirements still unknown (skip `not_eligible`). Change in `reminders.ts` if you want something else.
6. `faculty_study_program` from the contract is split into `faculty` and `study_program` because the form has both.

## Things the frontend needs to know

* The student pages still run on `StudentPreviewProvider` (localStorage). Nothing in the frontend calls `/me/*` or `/opportunities` yet; this API is ready for that swap.
* Empty profile fields come back as `null` (contract #1); the form uses `""` for "prefer not to say" — map `null → ""` when loading. `PUT /me/profile` accepts both.
* Frontend statuses use `not-met` / `needs-review` / `not-eligible`; the API uses the contract spelling `not_met` / `unknown` / `not_eligible`.
* `POST /auth/sign-in` returns role `contributor` for admins (the frontend type has no `admin`); `GET /auth/session` has the real role.
* `POST /auth/sign-up` answers 409 for an existing e-mail (the frontend has a message for it). That reveals that an account exists; the other endpoints (resend, forgot-password) do not.
* The proposal's demo uses real announcements (Badjatex, GEM, SM ITB). `SEED_DEMO=1` only adds **fictional** samples with `example.org` source links; Tyara should enter the real ones through the contributor API.

## Layout

```
migrations/001_init.sql     schema (Figure 4 + additions)
src/app.ts                  Fastify setup: CORS, CSRF origin check, idempotency, error format
src/modules/                auth, profile, opportunities (M2), rule-engine (M3), saved (M4), checklist+readiness (M5),
                            clashes (M6), reminders (M7), contributor (M8), admin, ai (optional)
src/lib/                    crypto, session, mailer (Resend / log / memory), rate limit, dates
src/jobs/run-reminders.ts   CLI entry for the daily job
test/                       rule engine + clash unit tests, API integration tests (real PostgreSQL)
```
