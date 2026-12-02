# Mapping a prescription onto the app

## Where things live

- Mutable data (clients, exercises + scores, routines, programs,
  program_days, assignments, sessions, set_logs, runs) is in Supabase; the
  digest script reads it. Schema: `supabase/schema.sql`.
- Reference data is TypeScript: muscles (`src/lib/data/muscles.ts`),
  modalities and their muscle modifiers (`src/lib/data/modalities.ts`),
  equipment (`src/lib/data/equipment.ts`).
- Equipment that bounds every prescription: half rack + spotter arms,
  pull-up bar, dip bars, Ohio bar (45 lb) and Bella bar (33 lb), plates
  down to 2.5s (the bar steps 5 lb until a pair of 1.25s is bought),
  **fixed dumbbells 3/5/8/10/15–50 lb in 5s**, flat/incline/decline bench,
  loop bands (orange < red < blue < green), two hip bands (14" easier, 12"
  harder — ordinal), 5 lb ankle-weight pair, Echo Bike, REP leg roller.
- **Freak Athlete Hyper Pro** (since 2026-12-01; equipment `hyper_pro` +
  `leg_developer`):
  - Nordic/GHD bench with incline settings (a lower setting is harder).
  - 45° and GHD back extension, GHD sit-up, glute-ham raise.
  - Plate-loaded leg developer: prone leg curl and seated leg extension as
    `machine` variants. One horn, logged as plates on the horn, 2.5 lb steps.
  - The Nordic incline setting has no field. It goes in the routine row's
    notes ("Incline 6").
  - Prone moves (Nordic, GHR, back extension, leg curl) are out for Arnold.
  - No cables. Reverse hypers only half-work on this bench, so they are left
    out.
- Evidence docs: `docs/exercise-scoring-references.md` (muscle scores),
  `docs/pt-exercise-references.md` (care routines, tiers).

## A routine row (`RoutineExercise`)

| Field | Editor control | Notes |
|---|---|---|
| exerciseId + modalityId | "Add exercise" picker / row menu → "Swap exercise" | a variant = exercise × implement; must exist in the catalog |
| sets | Sets stepper | |
| repMin / repMax | Reps: "Single" or "Range" toggle | timed exercises show **Seconds** instead (`durationSeconds`) |
| restSeconds | Rest (s) stepper, steps of 15 | |
| targetRir | Target RIR stepper 0–5 | leave blank for care/mobility |
| supersetGroup | Superset select: —, A, B, C | adjacent rows with the same letter run interleaved |
| unilateralMode | Mode: bilateral / alternating / single side | a single-side row's sets count once in coverage |
| bandRole | Band role select (only when the variant allows several) | a row can't pin a specific band; band is picked at log time → put "progress by band rank" in notes |
| notes | Notes text | cues, start load, progression rule, swap rule |
| conditioning | bike rows: pieces / piece / minutes / target watts / RPM | `echo_bike` (`cardio`); no muscle scores |

The editor autosaves about 1 s after the last change ("saving…" → "saved"),
through `saveRoutine` → the `save_routine` RPC (all-or-nothing).

## Catalog

- Ids and patterns come from the digest (`exercise_id`, pattern). Glute
  work available: `hip_thrust` (barbell, band), `glute_bridge` (bodyweight,
  band), `single_leg_glute_bridge`, `romanian_deadlift` (barbell, dumbbell),
  `single_leg_rdl`, `deadlift`, `good_morning`, `back_extension`,
  `bulgarian_split_squat`, `step_up`, `lunge`, `side_lunge`,
  `wide_stance_squat`, `squat`, `goblet_squat`, `side_lying_hip_abduction`,
  `lateral_walk`, `clam_shell`, `fire_hydrant`, `donkey_kick`.
- Missing that might be worth adding at `/exercises` (role scores:
  primary 10 / secondary 7 / supporting 4 / stabilizer 2; ≤2 primary, ≤9
  muscles): seated/bent-knee calf raise (soleus), pogo hops / jump rope
  (elastic runner work), single-leg hip thrust, B-stance RDL, Cossack squat,
  single-leg balance. Suggest these; never add them by SQL.

## Programs, assignments, and the launcher

- A program is weeks × weekdays (1 = Mon … 7 = Sun) of routines. Weeks can
  differ (blocks), but usually repeat.
- An assignment = person + program + start date + status
  (active/paused/completed). One active assignment per person.
- **Launcher gotcha:** the home launcher pre-selects today's program day by
  weekday. With no program day today, or no active assignment, it defaults to
  **the routine the person did last**, so an off-program household repeats
  one routine forever. An assignment past the program's last week shows a
  "finished program" prompt.
- Care routines (`_care` id suffix or a "Care:" name) stay out of the daily
  picker and are offered as finishers.

## Applying changes through the API (preferred)

The dev server on `:3000` (reuse it; never start a second) serves a JSON API
at `/api/v1`. It runs the same ops and validation as the editors, saves a
routine whole through one `save_routine`, and revalidates the pages.

```bash
set -a && . ./.env.local && set +a        # loads GYM_API_TOKEN (never echo it)
B=http://localhost:3000/api/v1
H="Authorization: Bearer $GYM_API_TOKEN"; J="Content-Type: application/json"
curl -s -H "$H" $B/clients                      # ids + active assignment
curl -s -H "$H" $B/routines/<id>                # rows, 1-based `order`
curl -s -X PATCH -H "$H" -H "$J" --data-binary @row.json $B/routines/<id>/rows/6
```

Write notes containing quotes, ° or → to a JSON file with Python's
`json.dumps` and send it with `--data-binary @file`; don't hand-escape them
in the shell.

| Change | Call |
|---|---|
| Edit row n's fields | `PATCH /routines/<id>/rows/<n>`, any subset: `sets`, `repMin`, `repMax`, `durationSeconds`, `restSeconds`, `targetRir`, `supersetGroup`, `unilateralMode`, `bandRole`, `notes`, `conditioning` |
| Swap row n's exercise | the same PATCH with `exerciseId` + `modalityId`. Band role and mode follow the new variant unless given; the prescription and notes stay |
| Add a row | `POST /routines/<id>/rows` `{"row": {exerciseId, modalityId, ...}, "at": n}`. Unset fields take the editor's defaults (3×10, RIR 2, 90 s) |
| Remove row n | `DELETE /routines/<id>/rows/<n>` (no confirm dialog) |
| New routine | `POST /routines` `{"name", "notes", "rows": [...]}` |
| Replace a routine | `PUT /routines/<id>` `{"name", "notes", "rows"}` (the GET shape) |
| Program info / grid | `PATCH /programs/<id>` `{name?, notes?}`; `PUT`/`DELETE /programs/<id>/days/<week>/<day>` `{"routineId"}`; `POST /programs/<id>/weeks` `{copyFromWeek?}`; `POST /programs/<id>/weeks/<w>/duplicate`; `DELETE /programs/<id>/weeks/<w>` |
| New program | `POST /programs` `{"name"}` |
| Assign / status | `POST /assignments` `{programId, clientId, startDate}`; `PATCH /assignments/<id>` `{"status"}`; `POST /assignments/<id>/restart` |
| Catalog | `GET`/`PUT /exercises/<id>` (an ExercisePayload; role scores 10/7/4/2 apply, so a PUT snaps hand-tuned seed scores, and Re-sync restores them); `POST /exercises/resync` |

**Close the routine in Chrome first.** An open routine editor holds the
whole row list and autosaves it, so its next save overwrites an API edit to
the same routine (last write wins; there's no version check).

**Re-sync never changes an existing variant** (its equipment, notes or
default). Change those with `PUT /exercises/<id>` or in the editor, then run
Re-sync to restore the hand-tuned scores the save snapped.

Errors come back as `{"error": "..."}` with 400 or 404 (503 means Supabase
didn't answer: retry), and nothing is written. An unknown field (a typo like `reps`) is an error, not a no-op.
Deletes still refuse referenced rows ("scheduled in a program …").

## Applying changes through the UI (Chrome, fallback)

Use the dev server (`npm run dev`; reuse one already on :3000, never start a
second). Load the claude-in-chrome tools, open a new tab, and:

1. **New routine:** `/programs` → "New routine name" input → "New routine"
   → redirects to `/routines/<id>`. Set "Routine notes".
2. **Rows:** "Add exercise" → the picker (search, pick the exercise ×
   implement variant) → the new row opens; set Sets / Reps (Single/Range) or
   Seconds / Rest / Target RIR / Superset / Mode / Band role / Notes. Click a
   row's summary line to open or collapse it. Wait for "saved".
3. **New program:** `/programs` → "New program name" → "New program" →
   `/programs/<id>` with one week. Set notes; pick the routine in the
   "Week 1 Mon" (etc.) select; then "Week 1 actions" → "Duplicate week" until
   the length is right (each duplicate inserts after that week).
4. **Assign:** the program page's assignment form: "Person to assign" select,
   "Start date", then "Assign".

**Set values with `form_input`, not keystroke typing.** The editors
autosave on a debounce and re-render mid-typing, and typed text loses
characters ("hamstring" saved as "hmstring") while the dev overlay logs
"Maximum update depth exceeded" at the notes `onChange`. That was seen with
synthetic keystrokes and not investigated further. `form_input` on the textbox or
number input sets the whole value at once and React picks it up. Rep ranges:
click "Range" first, then set max before min. Batch repeated menu clicks
(e.g. seven "Duplicate week"s) with one `javascript_tool` loop.

**Avoid these while driving Chrome: they open a blocking `confirm()`
dialog.** Row menu → "Remove", "Delete routine", "Delete program", "Remove
week", and removing an assignment chip. If something must be removed, ask the
user to click it, or swap/reuse the row instead.

Verify by re-running the digest scoped to the person/program, and compare
with the `/programs/<id>` "Weekly muscle coverage" panel.
