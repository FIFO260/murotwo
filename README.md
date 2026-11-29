# Life Dashboard

A personal life dashboard — finances, tasks, goals, habits, calendar and preventive check-ups in one place — built as a single-user,
installable web app with Next.js 16 and Supabase. Dark "glass over light" design on top of a moving video (or your
own photo) background, four colour themes plus a custom pair, and a phone-first PWA.

> The UI is in **Slovak**, amounts in **EUR**. Everything in the screenshots is demo data.

![Overview on desktop](docs/media/desktop-overview.png)

| Finance (Amber theme) | Tasks (custom colours) |
|---|---|
| ![Finance](docs/media/desktop-finance.png) | ![Tasks](docs/media/desktop-tasks.png) |

| Phone: overview | Phone: a transaction opens as a sheet | Phone: calendar agenda |
|---|---|---|
| ![Phone overview](docs/media/phone-overview.png) | ![Transaction sheet](docs/media/phone-transaction-sheet.png) | ![Calendar agenda](docs/media/phone-calendar.png) |

**Preventive check-ups** — when each one is due, booked as a calendar appointment, "Bol som" (I went) restarts the
interval:

| Desktop | Phone |
|---|---|
| ![Check-ups on desktop](docs/media/desktop-checkups.png) | ![Check-ups on a phone](docs/media/phone-checkups.png) |

**Quick entry** — `Ctrl/Cmd+Shift+E` from anywhere, amount first, repeat chips from history:

![Quick entry](docs/media/quick-entry.gif)

## Features

- **Overview** — today's tasks and upcoming events first, habits, weather, net worth, this month's spending, goals.
- **Finance** — accounts, transactions with categories, monthly budgets, recurring payments, savings goals, debts,
  investments (end-of-day prices from EODHD, at most once a day per symbol), a monthly savings/investment plan,
  JSON/CSV export. Quick entry with suggestions from history and natural-language input in the command palette.
- **Tasks** — list, kanban, projects and recurring tasks (RRULE), drag and drop, priorities.
- **Goals and habits** — milestones, progress, streaks, a year heatmap.
- **Calendar** — own events (recurring, all-day), Apple iCloud (CalDAV) and `.ics` subscriptions, layers.
- **Preventive check-ups** (part of the calendar) — each type with its interval and its own reminder threshold;
  status overdue / book now / booked / fine; booking creates a one-off appointment in a "Health" layer (teal plus
  an icon, never colour alone); logging a visit restarts the interval; a one-line hint on the overview only when
  something needs booking. Deliberately no diagnoses, results or health notes — only the type, doctor/place and
  dates.
- **Settings** — colour themes and a custom pair with live contrast checks, a background gallery (built-in video or
  up to 5 own photos/videos), weather places, keyboard shortcuts, display name.
- **PWA** — installable, works full-screen on iPhone (content between the safe areas, background edge to edge),
  an offline page — and deliberately **no data in any cache**.

## Stack

| | |
|---|---|
| Framework | Next.js 16 (App Router, Cache Components, Server Actions), React 19, TypeScript |
| Data and auth | Supabase — Postgres with row-level security, Auth with TOTP (MFA), Storage |
| UI | Tailwind CSS v4, Radix primitives wrapped as glass components, Motion and GSAP, Recharts |
| Hosting | Vercel (Frankfurt) + Supabase (eu-central-1) |
| Tests | Vitest, Playwright (+ axe), Robot Framework (Browser library) |

## Architecture

```mermaid
flowchart LR
  B[Browser / installed PWA] -->|HTTPS| P[proxy.ts]
  P -->|no session| L[sign-in]
  P -->|password only - aal1| O[TOTP code step]
  P -->|password + code - aal2| S[Server Components]
  S -->|"'use cache' + Suspense streaming"| R[(Supabase Postgres<br/>RLS + require_aal2)]
  B -->|Server Action| A[Zod validation → action]
  A --> R
  A -->|revalidatePath| S
  B -->|signed upload URL| ST[(Supabase Storage<br/>own folder, aal2)]
```

- **Reads** happen in Server Components under the signed-in user's own session — no service-role key anywhere.
  Slow parts stream in through `<Suspense>`; time-bound external data (exchange rates, prices, weather) uses
  `'use cache'`.
- **Writes** are Server Actions: Zod validation, session check, the write (RLS checks it again), revalidation.
- **Refreshes run when the app is opened** (calendar sync, prices) — there is no cron job, so no server-side
  secret with database-wide rights exists.
- **Backgrounds** are uploaded straight from the browser to Storage through a one-time signed URL issued by the
  server; the device then keeps the file in Cache Storage.

## Security model

- **Two factors everywhere.** Password + TOTP. Supabase marks a password-only session `aal1`; every table has a
  restrictive policy that requires `aal2`, so a stolen password alone reads nothing — not through the app and not
  through the public data API either.
- **Row-level security on every table** (own rows only), composite foreign keys `(id, user_id)` so a row can't
  point at another user's row, no access at all for the anonymous role.
- **Secrets stay on the server.** Calendar credentials are encrypted with AES-256-GCM; a test fails if a Server
  Action doesn't check the session; the client bundle is scanned for server-only names and values.
- **Headers.** A strict Content Security Policy (scripts only from the app, data only from its Supabase project,
  no `eval` in production), HSTS, `frame-ancestors 'none'`, `noindex`.
- **Rate limit.** A Vercel Firewall rule answers 429 to more than 10 sign-in attempts a minute per IP.
- **Readability as a rule.** No glass surface may be brighter than a fixed ceiling over any background: each
  background gets a minimum scrim, measured from its brightest blurred spot and enforced by the database.

## Testing

| Suite | What it covers | Size |
|---|---|---|
| **Unit** (Vitest) | money and date maths, parsing, recurrence, check-up status, contrast and colour tokens, guards | ~820 tests |
| **Playwright** (`e2e/`) | end-to-end flows; **axe** (WCAG 2.1 AA) on every page, phone and desktop; **RLS/aal2** checks straight against the data API; phone shell and safe areas with emulated insets; the PWA against a production build | 59 tests + 3 PWA |
| **Robot Framework** (`robot/`) | acceptance journeys written as Given / When / Then, a data-driven table, a security suite | 29 tests in 11 suites — see [`robot/README.md`](robot/README.md) |

![Robot Framework report](robot/docs/report.png)

Both browser suites run only against a separate development Supabase project, as a dedicated test user: a guard
refuses the production project and the owner's account before a browser opens.

## How it was built

Built in ten phases over about three weeks (F0 setup → F1 design system and shell → F2–F6 modules, with a
security phase F5.5 before the finance work → F7 settings, PWA, deployment and a final audit → F8 preventive
check-ups), with an **AI-assisted workflow**:

- **Claude Code** wrote the code from a plan per phase. Every plan was reviewed and approved by a human first, and
  every step that touched production (database migrations, backups, deployment settings) stopped for the owner to
  run.
- **Design reviews** at the end of each phase with a dual-agent critique and a technical audit (heuristic scores,
  detector, browser evidence), then a polish pass. Every look-changing fix was approved before it was built.
- **Real-device testing** on an iPhone for the installed PWA — several of the phone fixes came from those rounds.
- **A project wiki** (kept private) recorded decisions, runbooks and lessons learned, so each phase built on the
  last one.
- **Dependencies** follow a 14-day rule: no version younger than two weeks, for npm and Python alike.

## Run it locally

You need Node 22+, a Supabase project of your own and (for the browser tests) a test user with a TOTP factor.

```bash
npm install
cp .env.example .env.local          # fill in your Supabase URL + publishable key, ENCRYPTION_KEY, …
npx supabase db push --remote=<your-project-ref>   # applies supabase/migrations
npm run dev                         # http://localhost:3000
```

Create your user in the Supabase dashboard (sign-ups are disabled by design); the app asks for a TOTP factor on
the first sign-in. Then:

```bash
npm test                            # unit tests
npx tsc --noEmit && npm run lint && npm run build
node scripts/enroll-e2e-totp.mts    # once: TOTP factor for the e2e test user (see .env.example)
npm run test:e2e                    # Playwright, against your dev project
robot/setup.sh && npm run test:robot   # Robot Framework (needs uv)
```

The production project's ref in `e2e/prod-guard.ts` is a placeholder here — set your own, so the test suites can
never run against it.

## License

[MIT](LICENSE)
