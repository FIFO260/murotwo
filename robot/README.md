# Life Dashboard — Robot Framework acceptance suite

Readable, behaviour-level acceptance tests for [Life Dashboard](../), a single-user personal dashboard (finances,
tasks, goals, habits, calendar) built with Next.js 16 and Supabase. The UI is in Slovak; the scenarios are written in
English Given / When / Then, with the Slovak UI texts inside the steps.

```robot
An expense from the quick entry appears in Transakcie
    Given I am on    /financie/transakcie
    When I open the quick entry with the keyboard shortcut
    And I type the amount "12,50"
    And I say where: "RF Kaviareň"
    And I pay from the account "${ACCOUNT}"
    And I save the entry
    Then the quick entry shows "RF Kaviareň" saved as "-12,50 €"
```

## Why a second suite next to Playwright

The project's main regression suite is Playwright ([`../e2e/`](../e2e)): it runs in every block of work and checks
layout, accessibility (axe), the PWA and row-level security in detail. This suite answers a different question —
*does the product do what a person expects, read as a story?* — and shows Robot Framework's strengths: keyword-driven
scenarios a non-developer can read, data-driven tables, and a self-contained HTML report.

| | Playwright (`e2e/`) | Robot Framework (`robot/`) |
|---|---|---|
| Purpose | regression, edge cases, layout, a11y | user journeys as readable acceptance criteria |
| Style | TypeScript tests | keywords, Given / When / Then, tables |
| Runs | every block of work | on demand |

## What it covers

![Report of a full run (before F8): 28 tests in 10 suites, all passed](docs/report.png)

| Suite | Journey |
|---|---|
| `01_sign_in` | Password + TOTP (two steps); a wrong code gets a message that gives nothing away; sign-out ends the session |
| `02_quick_entry` | Ctrl/Cmd+Shift+E → amount → save → the expense is in Transakcie; deleting it takes two deliberate clicks |
| `03_savings` | A deposit moves a savings goal towards its target |
| `04_debts` | A repayment lowers what I still owe |
| `05_investments` | A holding is valued at the price I enter |
| `06_plan` | Paying what the monthly plan asks for ticks the month off |
| `07_tasks` | The "+" on Úlohy creates a task (it follows the page) that can be completed |
| `08_settings` | Colours apply at once and survive a reload; single-key shortcuts can be turned off; weather places |
| `09_security` | Without a session nothing opens; with only the password (aal1) no page opens and the data API — queried directly with that session — returns nothing and accepts nothing; the same reads with the code (aal2) do return data |
| `10_amount_parsing` | Data-driven (`Test Template`): how a typed amount is read — `12,50`, `1 234,5`, `+5`, `abc`, `0`… |
| `11_checkups` | A preventive check-up (F8): overdue → booked as a one-off appointment (check-up icon in the agenda) → "Bol som" on the appointment restarts the interval |

The data-driven table reads like a specification:

```robot
*** Test Cases ***                          AMOUNT          RESULT
Decimal comma                               12,50           -12,50 €
Thousands with a space, one decimal         1 234,5         -1 234,50 €
Plus means income                           +5              +5,00 €
Three decimals                              1,234           Zadaj sumu, napríklad 12,50.
Letters                                     abc             Zadaj sumu, napríklad 12,50.
```

## Safety: it can only ever touch test data

The suite creates and deletes data, so before a browser opens `libraries/guards.py` refuses to run unless:

- `NEXT_PUBLIC_SUPABASE_URL` in `kod/.env.local` is a Supabase project URL that is **not** production (the same
  production ref as the Playwright guard — a unit test keeps the two identical);
- the app runs locally (`BASE_URL` is `http://localhost:<port>`), never the deployed site;
- it signs in as the **dedicated e2e user** (`E2E_EMAIL` / `E2E_PASSWORD` / `E2E_TOTP_SECRET`), never the owner's
  account (`OWNER_EMAIL`).

Secrets never reach the report: the email and password are typed with `Fill Secret`, the TOTP code (RFC 6238,
standard-library Python in `libraries/totp.py`) is generated with the log level at `NONE`. Everything the suite
creates is prefixed `RF ` and removed in the suite teardown — also after an earlier run that was cut short.

## Run it

Needs [uv](https://docs.astral.sh/uv/), Node and a `kod/.env.local` pointing at the dev Supabase project (see
[`../.env.example`](../.env.example)).

```bash
robot/setup.sh          # once: .venv with the locked dependencies + Chromium for the Browser library
npm run dev             # the app, in another terminal
npm run test:robot      # unit tests of the suite's own Python, then the acceptance suite
```

Open `robot/results/report.html`. To watch the browser: `robot/.venv/bin/robot --variable HEADLESS:False
--outputdir robot/results robot/tests`.

## Layout

```
robot/
  requirements.in       direct dependencies, exact versions
  requirements.txt      full lock with hashes (uv pip compile --exclude-newer: nothing newer than 14 days)
  setup.sh
  libraries/            guards.py, totp.py, money.py (+ test_libraries.py)
  resources/            common (browser, sign-in), finance, tasks, settings keywords; data_api.js (security checks)
  tests/                one .robot file per journey
  docs/report.png       the screenshot above
  results/              report.html, log.html, failure screenshots (git-ignored)
```

Dependencies: Robot Framework 7.5.1, Browser library 21.0.0 (Playwright under the hood). Every package — direct and
transitive — was at least 14 days old when pinned, the same rule the app's npm dependencies follow.
