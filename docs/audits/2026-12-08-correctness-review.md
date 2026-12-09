# Correctness review — 2026-12-08

The same day's code audit (`docs/audits/2026-12-08-code-audit.md`) covered
cleanup: dead code, duplication, convention drift, file size. This review asked
the other question — **does the code do the right thing?** Lost writes, wrong
numbers, errors the user can't read, the code written that day (walks, blood
pressure), CI and accessibility.

Each finding is marked **fixed** (in this pass, on branch `cleanup-walks-bp`,
finished 2026-12-09) or **follow-up**. Line numbers are as the code stood
before this pass (commit `c577470`), so a fixed item's line may have moved.
Items already in either earlier audit are repeated only where something new
was found.

## Headline

- **The largest finding: in a production build, no server action's error
  message reached the user.** React sends only a digest for an error thrown in
  an action; the browser shows one fixed sentence. About 40 actions threw
  readable messages ("This client has runs — delete those first", "run
  supabase/migrations/…") that only `next dev` ever displayed. Actions now
  return their failure as a value. Confirmed on a production build before and
  after: the same request answered `500` with a digest, and now answers with
  the message.
- Fourteen smaller bugs, three in the live-session save path, were fixed with
  a test each. Two of them could lose or block work: an idle second tab could
  erase logged sets, and one decimal typed into a whole-number field blocked
  every later save of that session.
- Snapshot reads are faster: a table of several pages is now read in two round
  trips instead of one per page. Measured on a production build against the
  live database: about 0.70 s → about 0.54 s per page.
- Nothing here needs a migration.
- **Not seen on a device:** the two iPhone fixes (the Start bar above the home
  indicator, the run-time keypad). See "Not verified" below.
- Still first on the open list: the app has no lock (decided 2026-12-08: leave
  it).

Verification at the end of the pass: `npm run verify` passes (typecheck, lint
with zero warnings allowed, 735 unit tests in 55 files, production build);
`npm run e2e` passes (16 tests, production build, live database, throwaway
`e2e_` worlds only).

## Checked and fine

Read and left alone: snapshot paging and ordering; walks / blood-pressure
migration ↔ schema ↔ mappers ↔ parsers ↔ actions; every API route goes through
`apiRead`/`apiWrite`; the token compare; retries never re-send a write;
`sync_set_logs` ownership check; no stray date APIs, no DST or week-start
drift; ordinal / conditioning / ankle-weight guards on every e1RM and volume
path; set positions always renumbered; blood-pressure categories at every
boundary; no secrets tracked; no client file imports server code; timers all
cleaned up; the rest countdown uses wall-clock time.

## Fixed in this pass

### A. Error messages never reached the user in production

| Finding | Where | What changed |
|---|---|---|
| A message thrown by a server action is replaced by a fixed sentence in production (React sends a digest). `isMigrationError` could never match, so "migration errors are shown and kept" did not hold for set saves | ~40 actions in `src/lib/actions/`, 13 catch sites, `run-action.ts` | New `src/lib/action-result.ts`: `safely` / `formSafely` wrap an action's body and return `{ actionError }` / `{ error }`; `redirect()` and `notFound()` still pass through. `unwrap` turns the returned failure back into an `Error` in the browser. Every action is wrapped; every call site reads the result (`runAction`, `useFormAction`, `useDebouncedSave`, `unwrap`). Ops and the API still throw |
| Nothing stops the next action from throwing again | — | `action-result.test.ts` reads every file in `src/lib/actions/` and fails on an exported action that isn't wrapped, or a file that doesn't start with `"use server"` |
| Seven bare `<form action={…}>` uses could not show a failure: New program, New routine, add / update built-in routines, import / resync the catalog, Start workout | `src/app/programs/page.tsx`, `catalog-maintenance.tsx`, `workout-launcher.tsx` | `useFormAction` with the message beside the button: `MaintenanceForm` (was `maintenance-submit.tsx`), new `CreateNamedForm`, the launcher's Start. Also stops the New program / New routine double tap |
| `error.tsx` printed production's fixed sentence as if it were the cause, with a "missing table" hint that could never apply | `src/app/error.tsx` | New `ErrorDetail`: the real message when there is one, otherwise a plain sentence and the digest to look up in the server log |
| A database outage skipped `error.tsx` altogether: the root layout awaited the snapshot | `src/app/layout.tsx:41` | The seed banner loads in its own small component inside `Suspense` and swallows a failure, so the page's error lands in `error.tsx` with the nav still there. New `global-error.tsx` for a failure of the layout itself |

### B. Small bugs

| # | Finding | Where | What changed |
|---|---|---|---|
| 1 | **Run sync could jam for good.** A Strava run of distance 0 (or a Garmin one whose time rounds to 0) failed the single batched insert; the sync window never advanced; opening Cardio re-ran it and failed every time. The Strava / Garmin requests had no timeout | `running.ts:300`, `actions/runs.ts:120` | `planRunSync` drops runs that can't be stored and counts them as skipped; both providers get the 10 s deadline (`timeoutFetch`, now named per service in its message) |
| 2 | **The picker's "Recent" was the household's order**, not the person's: one last date per variant across everyone | `queries.ts:221-242, 306-316` | Last date per person; the test now checks the order it claimed to |
| 3 | **A bike piece logged with nothing entered and no target vanished** from the Cardio week line and history | `conditioning-history.ts:31, 44` | The `conditioning !== null` filters are gone |
| 4 | **False PR badges**: "PR · e1RM 93 lb (prev 93 lb)" after rounding; a 0 lb set gave e1RM 0, so the next session was a "PR (prev 0 lb)" | `queries.ts:293`, `modality.ts:220` | One rule, `beatsE1rm` (the existing 1% gain, moved to `modality.ts`), used by the recap and by stall detection; no e1RM at 0 lb or less |
| 5 | **One decimal in a whole-number field blocked every structural save and Finish.** "8.5" reps failed the whole list; 30.5 s passed the app check and Postgres refused it; the bad value sat in the snapshot, so reloads retried it | `ui.tsx:91`, `validate.ts:174-175` | `integer` on `NumberInput` / `StepperInput` (digit keypad, a typed fraction is dropped) for reps, seconds, feet, watts, rpm, sets and rest; seconds and feet validated as counts; the message names the set ("bench press, set 2: Reps must be a whole number…") |
| 6 | **Values that passed validation and then failed in the database** with a raw error: 0.004 miles rounds to 0; `2026-02-31` passed `isIsoDate`; scheme `99x999/999` made a 55-hour piece | `forms.ts:46-55, 131-142`, `validate.ts:107`, `conditioning.ts` | The rounded miles are checked; `isCalendarDay` wants a real day; a piece is capped at 4 hours (`MAX_PIECE_SECONDS`) in validation and in the picker |
| 7 | **The blood-pressure legend disagreed with the code**: 85/55 matched "normal" (code: low), 125/55 matched two lines | `blood-pressure.ts:26-33` | The legend is the decision list itself, in order ("the first line that fits"); a test checks it against `bpCategory` for every reading from 50–230 over 30–140 |
| 8 | **Start button partly under the phone tab bar** on an iPhone with a home indicator (`bottom-16` ignored the safe-area inset); same for the routine editor's Coverage button | `workout-launcher.tsx:135`, `routine-editor.tsx:197` | One value, `--above-tab-bar` in `globals.css`. *Not seen on a device* |
| 9 | **A run's time couldn't be typed on an iPhone**: the `numeric` keypad has no ":" | `running-section.tsx:202` | `inputMode` removed. *Not seen on a device* |
| 10 | Program **Duplicate** copied stale text when pressed within a second of typing; **Delete** didn't cancel the pending autosave | `program-editor.tsx:104-113` | Flush before duplicate, cancel before delete (resumed if the delete fails), as the routine editor does |
| 11 | `reset_data.sql` step 2 could not run: the truncate left out tables that reference the ones it names | `supabase/reset_data.sql:16` | All in one statement |
| 12 | Home read the clock twice; the two could disagree at midnight | `app/page.tsx:17-18` | `isoDow(today)`; `todayDow` deleted |
| 13 | **New ids carried 32 random bits.** A clashing set id makes `sync_set_logs` fail on every retry | `ids.ts:13` | 12 characters (`ID_SUFFIX_LENGTH`), set ids included; existing ids untouched |
| 14 | Five deletes reported success for an id that isn't there (the API answered `200`) | `ops/routines.ts:166`, `ops/programs.ts:190, 261`, `ops/exercises.ts:156`, `actions/clients.ts:100` | `runMatched` — "not found", 404 from the API |

### C. Live-session saving

| Finding | Where | What changed |
|---|---|---|
| **An idle second tab could erase logged sets.** On hide, every tab wrote the list it held to the shared snapshot, changed or not. With a session open in two tabs, the idle one replaced the snapshot with its old list; the logging tab's next load "restored" that list and synced it, deleting the newer sets | `use-set-editor.ts:134-135` | A tab writes the snapshot on hide only while it has a row or a snapshot write still pending |
| A save that failed as the tab went to the background was swallowed: no message, no retry until the next structural change | `use-set-editor.ts:141` | Shown and retried like any other failed save when the page is only hidden; left to the snapshot on unload |
| A save error stayed on screen after a later sync had stored everything | `use-set-editor.ts:283` | Taken down by the next whole-list sync that succeeds with the list unchanged. A migration error stays |

### D. Speed and CI

| Finding | Where | What changed |
|---|---|---|
| Snapshot pages were fetched one after another; `set_logs` (2,359 rows, three pages) gains a request every few weeks, on every page load | `db/paging.ts:12-16` | The first page asks for the row count and the rest are requested together; the old loop is the fallback when the table changed size meanwhile. Six requests each to `/`, `/users`, `/programs` on a production build: typically 0.70 s before, 0.52–0.56 s after |
| The `e2e-live-db` concurrency group covered the whole workflow, so a waiting run — typecheck and unit tests included — was cancelled when another queued behind it. No build step of its own (code audit, follow-up 11). No API route ran in CI: `mirror.spec.ts` skipped itself for want of a token | `.github/workflows/ci.yml` | Two jobs. `verify`: typecheck, lint, unit tests, production build, with no secrets. `e2e`: needs `verify`, alone holds the group, sets a throwaway `GYM_API_TOKEN` |
| Lint warnings didn't fail anything | `package.json` | `eslint --max-warnings 0` (the count was zero) |

### E. Accessibility

| Finding | Where | What changed |
|---|---|---|
| Every page was titled "Nates Gym" | `layout.tsx` | A title template; each page names itself ("Plan · Nates Gym", a program's, routine's or person's name via `snapshotTitle` in `src/lib/page-title.ts`) |
| The current page was marked by colour only; the two navs had no names | `nav.tsx` | `aria-current="page"`; "Main" and "Main, tab bar" |
| Card-colour swatches had no accessible name | `profile-fields.tsx:31-43` | Each radio is named ("Blue", "No color"), inside a named group |
| Rep-range steppers had no label | `routine-rx-fields.tsx:141-165` | "minimum reps" / "maximum reps" |
| A skipped set was marked by strike-through only | `set-chips.tsx:16-21` | Hidden text "skipped" |
| The weekly bars' label sat on a plain `div`, where it is ignored | `weekly-bars.tsx:22` | `role="group"` (not `img`, which would hide each week's printed number) |

## Tests added

- Unit: `action-result.test.ts` (including the every-action-is-wrapped check),
  `ops/deletes.test.ts`, and new cases in the running, strava, garmin,
  timeout-fetch, queries, conditioning, modality, math, validate, forms,
  periods, blood-pressure, ids and paging tests.
- E2E, `discard.spec.ts`: discarding a session that was finished elsewhere
  shows the server's words; resuming one that was discarded elsewhere shows
  them beside the Start button.
- E2E, `reload.spec.ts`: an idle second tab can't undo what the first one
  logged; an edit whose save failed as the tab went to the background still
  gets saved; a save error goes away once a later save has stored everything.

The three `reload.spec.ts` tests were each run against the old behaviour first
and failed there. The first draft of the two-tab test passed against the old
code — the logging tab's own reload rewrote the snapshot and hid the bug — and
was rewritten to open a fresh page, as an evicted tab would.

## Not verified

- **B8 and B9 need an iPhone.** In a 390-px desktop browser the Start button
  ends 61 px above the tab bar, but that browser has no safe-area inset, which
  is the whole of the bug. The run-time field was not tried on an iOS keypad.
- **The new CI workflow has not run on GitHub** (nothing is pushed). The file
  parses, and its build step was run locally with the same placeholder
  settings.
- **`global-error.tsx` was not seen rendered**; it shows only when the root
  layout itself fails.
- The resume-failure e2e test was not run against the old launcher.
- Accessibility changes were checked by role and name in Chromium, not with a
  screen reader.
- Screens were checked on a production build in light mode at desktop and
  phone widths; dark mode was not looked at again (no colour changed).

## Follow-ups (not done)

1. **No lock on the app** *(carried over, top of both earlier audits)*.
   Nothing stands between the internet and every page and action. **Decided
   2026-12-08: not protected, leave it for now.** It stays first here.
2. **Code-audit follow-ups 1–10 and 12** are unchanged (multi-row writes that
   are not all-or-nothing, `schema.sql` not re-runnable, …). Follow-up 11, the
   CI build step, is done.
3. **A program serves week 1 before its start date.** `routineForDay`
   (`queries.ts:436`) gives a person next Monday's program this week, and the
   session never ticks a day off. One line (return nothing before
   `startDate`), but it changes what the launcher offers — needs a yes.
4. **A second device's old snapshot can still overwrite newer server data.**
   The two-tab fix covers one browser. Closing this needs a base-version check
   on restore; "one device runs a session" stays the rule until then.
5. **Bodyweight PRs follow the scale, not the lift.** The recap's PR uses
   bodyweight + added load, so gaining 5 lb "PRs" pull-ups, while
   `progression.ts` says weigh-in drift isn't progress. Needs a decision on
   what a bodyweight PR is.
6. **The dumbbell stepper steps 2.5 lb** through pairs that are 3 / 5 / 8 /
   10 / 15… *(carried over)*; native `confirm()` at nine places; no undo.
7. **The 404 page has no title of its own** (it keeps "Nates Gym").
8. Low, noted only: same-day walks and readings order by random id; the
   archive importer (`scripts/strava-import.mjs`) doesn't dedupe against
   Garmin runs; `2026-11-16-hardening.sql` needs the "optional" runs
   migration; the rest countdown is lost on reload; no security headers in
   `next.config.ts`; the resync timer in `use-set-editor.ts` is not cancelled
   on unmount.

What is left before the branch is done — committing this work, the two iPhone
checks, the walk and blood-pressure write paths — is one list: "Still open on
this branch" at the end of `2026-12-08-code-audit.md`, updated 2026-12-09.
