# Code audit — 2026-12-08

A read of the whole codebase for things to clean up: dead code, duplicated
helpers, files doing several jobs, drift from the project's own rules
(`AGENTS.md`), inconsistencies and test gaps. Each finding is marked **fixed**
(in this pass, on branch `cleanup-walks-bp`) or **follow-up**.

Line numbers are as the code stood before this pass (commit `f22db3d`), so a
fixed item's line may no longer exist. Items already listed in
`docs/audits/2026-11-24-site-audit.md` and still open are marked *carried
over*.

## Headline

- The codebase is in good shape. No TODOs, no `any`, no unused files or
  dependencies, no API route that skips `apiRead`/`apiWrite`, every RPC is
  registered in `RPC_MIGRATION`.
- The debt was small and of four kinds: a handful of dead exports, helpers
  copied between files, places where the code had drifted from `AGENTS.md`,
  and five files that each mixed several jobs.
- Everything fixed here is behaviour-neutral. The unit suite passed unchanged
  through every step (587 tests before, 596 after the added parser tests) and
  the touched screens were checked in a browser.
- The largest thing **not** fixed: several writes that touch many rows are not
  all-or-nothing (see Follow-ups, item 1).

## Fixed in this pass

### Dead code and stale text

| Finding | Where | What changed |
|---|---|---|
| Unused type `SetListSnapshot` | `src/lib/pending-saves.ts:16` | Deleted |
| Unused constant `WARMUP_MINUTES` | `src/lib/warmup.ts:43` | Deleted |
| `assignmentToRow` used only by its own test | `src/lib/db/mappers.ts:368` | Deleted; the test now checks `rowToAssignment` against a row literal |
| Unused `Block.reps` getter | `e2e/pages/session.ts:32` | Deleted |
| Unused colour token `accent-warm-soft` | `src/app/globals.css:36,124` | Deleted (`danger-fg` stays: `AGENTS.md` reserves it) |
| Postgres function `fill_exercise_cues` is never called and is not in `schema.sql` | `supabase/migrations/2026-11-18-exercise-cues.sql` | New optional migration `2026-12-08-drop-fill-exercise-cues.sql` drops it; the old file's header says so |
| Comment describes hatching that no longer exists | `src/components/meter-rows.tsx:8-9` | Rewritten |
| Comments out of date | `src/lib/validate.ts:75-78`, `src/lib/meters.ts:18-19`, `src/app/users/page.tsx:190`, `supabase/reset_data.sql` | Rewritten |
| README describes `/workout`, `/workout/group` and `/metrics/heatmap` as pages (they redirect) and the bike form as it was before avg-watts + effort | `README.md` | Features section rewritten; walks and blood pressure added |
| `@types/node` is `^20`, CI runs Node 22 | `package.json` | `^22` |

### Convention drift (`AGENTS.md` rules the code had stopped following)

| Rule | Finding | What changed |
|---|---|---|
| A `"use server"` file exports only async actions | `RunSyncResult` type in `src/lib/actions/runs.ts:54`; `CreateFoodInput` in `src/lib/actions/nutrition.ts:14` | Moved to `src/lib/running.ts` and `src/lib/nutrition.ts` |
| An un-migrated DB gets a "run file X" error | `RPC_MIGRATION.sync_set_logs` named an older file (`src/lib/actions/_helpers.ts:53`) | Points at `2026-11-23-bike-effort.sql` |
| Query functions are pure | `clientSummaries` defaulted to `new Date()` (`src/lib/queries.ts:57`) | Takes `isoToday` from the page |
| Row shapes live only in the mappers | `createClient`/`updateClient` built snake_case rows (`src/lib/actions/clients.ts:16-23`), `parseProfile` returned one (`src/lib/validate.ts:305-352`), `finishSession` built its patch inline (`src/lib/actions/workout.ts:137-143`) | `parseProfile` returns a camelCase `ClientProfile`; new mappers `clientProfileToRow` and `finishToRow` |
| Parsing and validation are pure functions with tests | Weigh-in parsing inside the action (`src/lib/actions/weigh-ins.ts:16-27`); food checks inside the action (`src/lib/actions/nutrition.ts:34-40,71-74`) | `parseWeighInForm` in `forms.ts`; `foodFromInput` / `foodLogProblem` in `nutrition.ts`; tests added |
| Deletes report "nothing matched" | `deleteWeighIn` and `deleteFoodLog` ignored a delete that matched no row | Both use `runMatched` like the other deletes |
| E2E worlds clean up after themselves | `deleteWorld` left a world's `weigh_ins`, `runs` and `food_logs`, so a test that logged one would strand its client on the foreign key (`e2e/support/db.ts`) | Clears them (and the new `walks` and `bp_readings`) before the clients |

### Duplicated helpers

| Finding | Where | What changed |
|---|---|---|
| `withoutKey` written twice | `exercise-editor.tsx:65`, `routine-editor.tsx:53` | One generic in `src/lib/row-keys.ts` |
| `clamp` written twice | `piece-picker.tsx:143`, `src/lib/modality.ts:353` | One in `src/lib/math.ts`, with a test |
| The focus-ring class string typed out inline | about 16 files, e.g. `nav.tsx:33,71`, `lift-list.tsx:51`, `workout-launcher.tsx:105,204` | All use `FOCUS_RING` from `ui.tsx` |
| Small tag pills hand-rolled with their own classes | `session-block-list.tsx:247,252,259`, `workout/session/[sessionId]/page.tsx:93,99`, `users/_components/exercise-view.tsx:79`, `routine-editor.tsx:430` | New `Tag` component in `ui.tsx` (tone + size) |
| "Which day was this set done" lookup repeated nine times | `conditioning.ts`, `queries.ts:200`, `planning.ts:154` | `setDate(data, set)` in `src/lib/gym-data.ts` |
| `String(formData.get(x) ?? "")` repeated in the actions | `src/lib/actions/*.ts` | `formText(form, name)` in `forms.ts` |

### Oversized files

Code was moved, not changed. No barrel files.

| File (lines before) | Now |
|---|---|
| `src/lib/validate.ts` (865) | `validate.ts` (id/enum guards, set and routine row rules, exercise payload rules), `forms.ts` (form parsers), `api-bodies.ts` (JSON API body parsers). Tests split the same way. |
| `src/lib/conditioning.ts` (479) | `conditioning.ts` (the rules of one piece: schemes, labels, targets; nothing that takes `GymData`) and `conditioning-history.ts` (what a person has ridden before) |
| `src/app/exercises/_components/exercise-editor.tsx` (764) | A 285-line shell plus `exercise-editor-rows.ts`, `exercise-score-rows.tsx`, `exercise-variant-rows.tsx`, `exercise-reference-preview.tsx` |
| `src/components/routine-editor.tsx` (611) | A 234-line shell plus `routine-rx-fields.tsx`, `routine-row.tsx`, `routine-coverage-sheet.tsx` |

`AGENTS.md` now names `forms.ts`, `api-bodies.ts` and `conditioning-history.ts`.

### Findings that turned out smaller than first read

Recorded so they aren't "found" again:

- **Two `Captioned` components** (`set-row.tsx:305`, `routine-editor.tsx:73`)
  are different layouts, not copies. The set-row one was renamed
  `UnitCaption`; they were not merged.
- **`person-header.tsx:57-60`** is an outlined warm link, not
  `buttonClass("primary")`. Only its focus ring changed.
- **The routine editor's Single/Range control** is a joined segmented control,
  not a `toggleChipClass` chip. Left as it is; the doc comment on
  `toggleChipClass` was corrected.
- **The mono set-summary chips** at `session-block-list.tsx:417` are not tags
  and were left alone.
- **`conditioning.test.ts`** stayed one file: the two halves share fixtures.

## Follow-ups (not done)

In rough order of value.

1. **Multi-row writes that are not all-or-nothing** *(carried over)*.
   `AGENTS.md` says a write touching several rows must be a Postgres function.
   Four are still a series of separate requests, so a failure part-way leaves
   half the work done: `insertSessions` (starting a group), duplicating a
   program, the catalog import / resync, and the run sync
   (`src/lib/actions/runs.ts`). Each needs an RPC in `schema.sql` plus a
   migration.
2. **`schema.sql` is not re-runnable**, though four in-app notices say "run
   `supabase/schema.sql`" (for example the Food card on the Log tab). Its
   `alter table … add constraint` lines fail the second time. Either make the
   file idempotent or point those notices at migrations.
3. **Four functions build a one-set label** and **four places test "is this a
   bike piece"** in slightly different ways *(carried over)*. Each family
   should become one helper (`isStrengthPattern` already exists for the
   opposite question).
4. **Unit-test gaps**: `src/lib/routine-time.ts`, `src/lib/db/mirror-source.ts`
   and the three ops files (`src/lib/ops/`) have no tests beside them. The ops
   need a database, so they are covered only by the e2e suite.
5. **`src/components/use-set-editor.ts` (502 lines)** was deliberately not
   split. It is the live-session save path ("don't regress") and only the
   database-backed e2e suite protects it. Split it only alongside a test that
   runs without the database.
6. **Validation still inside `src/lib/ops/programs.ts`** rather than in the
   pure layer, and **raw row reads** in `src/lib/actions/runs.ts` and the ops
   that bypass the mappers.
7. **`src/components/ui.tsx` (584 lines) holds domain pieces** (status labels,
   meter bits) beside the generic controls *(carried over)*.
8. **`MODALITY_COLORS` holds hex values** in a `.ts` file. The rule is "never
   hardcode a hex in a component"; these should be tokens in `globals.css`
   like the `--group-*` hues.
9. **Exports used only inside their own file** (a dozen or so across
   `src/lib/`). Harmless; un-export when next touching each file.
10. **Redirect-only routes** (`/workout`, `/workout/group`, `/metrics`,
    `/metrics/heatmap`) can go once nothing links to them.
11. *(Done 2026-12-09 — see `2026-12-08-correctness-review.md`, section D.)*
    **CI has no build step of its own.** `.github/workflows/ci.yml` runs
    typecheck, lint and unit tests, then the e2e suite; the production build
    happens only inside Playwright's web-server start. A build failure
    therefore shows up as "the e2e server didn't start". Add `npm run build`
    before the e2e step.
12. **A blood-pressure chart.** `ProgressChart` draws one series with one
    point per day; blood pressure needs two series and daily means.

## Added after the cleanup (same branch)

Not audit findings, listed so this document matches the branch:

- **Walks**: table `walks`, `src/lib/walking.ts`, a log bar and a Walking
  section on Clients › Cardio. Migration `2026-12-08-walks.sql`.
- **Blood pressure**: table `bp_readings`, `src/lib/blood-pressure.ts`, a
  card and a history list on Clients › Log. Migration
  `2026-12-08-blood-pressure.sql`.
- `cardioWeekLine` moved to `src/lib/cardio.ts` and now covers runs, walks and
  bike pieces.

## Still open on this branch (as of 2026-12-09)

The commits on `cleanup-walks-bp` (through `c577470`) are local and not
pushed. On top of them, **the correctness review's changes are not committed**
— about a hundred files in the working tree
(`docs/audits/2026-12-08-correctness-review.md` lists every one by finding).
`npm run verify` and `npm run e2e` pass on that tree.

What is left before the branch can be called done:

1. **Commit the review's work**, one finding per commit as this audit asked
   (groups A–E in the review are the natural order), then push. The first push
   is also the first run of the new two-job CI workflow — watch it; it has
   only been parsed and its build step run locally.
2. **Try two fixes on an iPhone**, which no desktop browser can show: the
   Start button and the routine editor's Coverage button sit clear of the tab
   bar and the home indicator; a run's time ("27:30") can be typed.
3. **Test the walk and blood-pressure write paths.** Both tables now exist
   (the migrations have been run; both were empty on 2026-12-09): log a walk
   with and without miles, check the next form starts at the last distance,
   delete it; log a reading for today and for a past day, check the category
   word, the 30-day average and the legend, delete it.
4. **Look at the walk and blood-pressure forms at phone width and in light
   mode**, with real rows. They were only seen at desktop width in dark mode,
   with temporary sample data.
5. **Decide on the legend's last sentence** (`bp-history.tsx`). It quotes the
   American Heart Association's guidance for a reading over 180/120
   (re-measure, contact a doctor, call 911 with symptoms). This was not asked
   for; remove it if the legend should only explain the categories.
6. **Two decisions the review left open**: whether a program should stay out
   of the launcher until its start date (today it serves week 1 early), and
   what counts as a bodyweight PR (today it follows the scale). Both are in
   the review's follow-ups, items 3 and 5.
7. Optional: run `2026-12-08-drop-fill-exercise-cues.sql`.

The app lock stays as decided on 2026-12-08: not protected, left for now.
