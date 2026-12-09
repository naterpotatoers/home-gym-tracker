# Nates Gym

A training app for a household garage gym: build programs, run workouts (solo
or everyone at once from one phone), and explore strength history — backed by
an honest data model that never fakes a number it doesn't have.

## Features

- **Program builder** (`/programs`, `/routines`) — author daily routines
  (exercise + implement, sets, rep range, rest, RIR, supersets) with a live
  muscle-coverage preview; arrange them on a weeks × days grid; see which
  muscles a week neglects; assign programs to people.
- **Today** (`/`) — the home page is the workout launcher: tick who is
  training, confirm each person's plan, one Start. One person gets the solo
  runner, more than one the shared group board. (`/workout` and
  `/workout/group` are old links that redirect here.)
- **Workout runner** — every set is prefilled from your last performance and
  editable per set; exercises can be swapped mid-session. Ends with an
  optional effort check-in (session RPE 1–10 + how you felt).
- **Group board** — several people training at once, staggered across
  equipment, all logged from one shared device. One tap logs a set as
  prefilled; rest countdowns show whose turn it is.
- **Clients** (`/users`) — per-person hub with four tabs: Progress (per-lift
  e1RM charts and trends, recent workouts, PR call-outs on each session
  recap), Cardio, Log (body weight, blood pressure and food for one picked
  day) and Profile.
- **Running** (Clients › Cardio) — runs synced from Strava and/or Garmin (a
  run seen through both is kept once) or logged by hand: this week's runs and
  miles, twelve weeks of mileage, pace and heart rate. Runs live in their own
  table and never count as lifting volume.
- **Walking** (Clients › Cardio) — log a walk afterwards: the day, how many
  minutes, and, only if known, the miles, how it felt and a note. Miles start
  at the last walk's distance. Weeks are tallied in minutes; miles are shown
  only for the walks that recorded them ("4.4 mi over 2 of 3 walks"), and
  there is no pace. Walks are their own table and never count as running
  mileage.
- **Conditioning** (Echo Bike) — put bike pieces anywhere in a routine (warm-up
  or finisher; the console's 20/10 and 10/20 presets, custom rounds, or steady
  minutes) with a target in watts and/or RPM. After a piece you enter average
  watts and how hard it felt; the other console numbers sit behind "More
  numbers". Each person's target carries over from their last piece, and the
  card shows how today compared with their last ride of the same kind. Only a
  steady target steps up by itself (after it is met twice in a row); interval
  rides are not judged against the target, because the console's average runs
  through the rests. Shown on Clients › Cardio, never in lifting volume or the
  heat map. (A dumbbell or barbell set logged at 0 lb is saved as bodyweight.)
- **Blood pressure** (Clients › Log) — top and bottom number, plus pulse, time
  and a note when wanted. The history shows each reading with the category it
  falls in as a word (American Heart Association chart for adults, plus
  "low"), a 30-day average and a legend. The app records and labels; it does
  not give medical advice.
- **Muscles** — front/back body figures: the routine and program builders
  color them by prescribed per-muscle coverage, "Explain exercise" by role,
  and Library › Muscles (`/exercises?view=muscles`) by muscle group.
  (`/metrics/heatmap` is an old link that redirects there.) Band-only work is
  rank-based and never gets fake pounds.

## Setup

```bash
npm install
```

Create `.env.local`:

```
SUPABASE_URL=<your project url>
SUPABASE_PUBLISHABLE_KEY=<your publishable key>
```

Server-only on purpose (no `NEXT_PUBLIC_` prefix): every read and write goes
through the server, so the key never ships in a browser bundle. Set the same
two names in your Vercel project's environment variables.

**HTTP API (optional):** add `GYM_API_TOKEN=<openssl rand -hex 32>` to turn on
the token-protected JSON API at `/api/v1` (routines and their rows, the
exercise catalog, programs, assignments). It runs the same validated writes
as the app's editors. Without the variable every `/api/v1` route answers 503;
set it in Vercel too to use the API on the deployed site. Example: swap row 6
of a routine to the machine leg curl:

```bash
curl -X PATCH -H "Authorization: Bearer $GYM_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"exerciseId":"prone_leg_curl","modalityId":"machine","repMin":10}' \
  http://localhost:3000/api/v1/routines/<routine-id>/rows/6
```

Routes live under `src/app/api/v1/`; `GET /api/v1/routines/<id>` (and the
exercise equivalent) returns the same shape a `PUT` takes. One exception: an
exercise PUT must send role scores (10/7/4/2), which the built-ins' hand-tuned
scores aren't. Don't edit a routine through the API while it's open in the
editor: the editor saves its whole row list and would overwrite the change.

**Wall display:** `GET /api/v1/mirror` returns the running sessions (still
`planned`, started today or in the six days before, since Resume keeps a
session's date) ready to draw: per person the routine, sets done, the current set, and every set in
the order it is performed with its target line, cues and the rest that
follows it. A second screen in the gym polls it (every 2 s while someone
trains), so it reads only the rows those sessions touch instead of the whole
snapshot. The shape is `MirrorBoard` in `src/lib/mirror.ts`; its `v` field
goes up when the shape changes. The database doesn't record which set is
current or when a rest began (both live on the iPad), so the current set is
the first unfinished one and the display times the rest itself. Finishers
added on the iPad are recognised from the sets, as the continue prompt does,
so they are ordered and rested as there. The e2e
suite's people are left out unless you add `?test=1`.

```bash
curl -H "Authorization: Bearer $GYM_API_TOKEN" http://localhost:3000/api/v1/mirror
```

**Database (one time):** run `supabase/schema.sql` in the Supabase SQL
editor (the publishable key can't create tables), then start the app and add
people at `/users`. Until then the app runs read-only off the TypeScript seed
and shows a banner.

**Database updates:** an existing database catches up by running the files in
`supabase/migrations/` it hasn't seen yet, oldest first. Each is safe to run
twice. A write that needs a newer migration fails with a message naming the
file.

### Strava sync (optional)

Runs import from Strava for one person. Credentials stay in server env vars
only — never the database, which anyone holding the publishable key can read.

1. Run `supabase/migrations/2026-11-07-runs.sql` in the Supabase SQL editor.
2. Create an API app at <https://www.strava.com/settings/api>. Any name and
   website work; set **Authorization Callback Domain** to `localhost`.
3. Add to `.env.local`:
   ```
   STRAVA_CLIENT_ID=<Client ID>
   STRAVA_CLIENT_SECRET=<Client Secret>
   STRAVA_ATHLETE=<the gym client id the runs belong to, e.g. nate>
   ```
4. `node scripts/strava-auth.mjs`: open the printed link and click
   Authorize. The browser lands on a `localhost/exchange_token?...code=…` page
   that won't load; copy the `code` value, then run
   `node scripts/strava-auth.mjs <code>` and add the printed
   `STRAVA_REFRESH_TOKEN=…` to `.env.local`.
5. Restart the dev server. Add the same four variables in Vercel → Settings →
   Environment Variables, then redeploy.

The athlete's Clients › Cardio tab syncs on open (at most every 30 minutes) and has a **Sync Strava**
button. The first sync pulls the last 90 days. If Strava ever rejects the
token, repeat step 4.

**Older history:** the live sync looks back only 90 days. To backfill further,
request your archive on Strava (Settings › My Account › Download or Delete
Your Account) and run
`node scripts/strava-import.mjs <archive>/activities.csv <clientId>`. That
command is a dry run; add `--write` to insert. It imports runs only, skipping
hikes, walks and rides. Each run is keyed on the same `strava:<id>` as the
sync, so re-running the import, or a later sync, never creates duplicates.

### Garmin sync (optional)

Runs can also come straight from Garmin Connect via Garmin's free Personal
API (your own data only). A run that also reached Strava is recognized (same
day, distance within 2%, time within 90 s) and kept once.

1. Run `supabase/migrations/2026-11-16-hardening.sql` (it allows Garmin as a
   run source).
2. Create a key at <https://connect.garmin.com/app/settings/personalApiToken>.
   It is shown once and expires after the 30/90/180/365 days you pick; Garmin
   emails a week before it does.
3. Add to `.env.local` (and Vercel):
   ```
   GARMIN_API_KEY=<the key>
   GARMIN_ATHLETE=<the gym client id the runs belong to, e.g. nate>
   ```

The athlete's Cardio tab gets a **Sync Garmin** button (also auto-syncs on
open, at most every 30 minutes). Garmin activities carry no easy/long/race
tag, so imports arrive as easy runs. When the key expires, the sync says so; make a new one and
replace `GARMIN_API_KEY`.

```bash
npm run dev    # http://localhost:3000
npm run build
npm run lint
```

## Architecture

**Hybrid storage.** Hand-curated reference data lives in TypeScript
(`src/lib/data/`: muscles, modalities, equipment) where union types make a
typo'd id a compile error. Data that grows or gets edited — clients, the
exercise catalog (with muscle scores and variants), routines, programs,
assignments, sessions, set logs, weigh-ins, runs, walks, blood-pressure
readings, foods, food logs — lives in
Supabase; the schema is `supabase/schema.sql`. The exercise catalog and the
pre-built Care routines are seeded from TypeScript via import buttons at
`/exercises` and `/programs`, with the TS files doubling as the read-only
fallback before the tables exist. The evidence behind the muscle scores and
care prescriptions is documented in `docs/exercise-scoring-references.md` and
`docs/pt-exercise-references.md`.

**Snapshot reads.** `loadGymData()` (`src/lib/db/snapshot.ts`, server-only)
fetches all mutable tables per request into a `GymData` object. Every query
function in `src/lib/queries.ts` / `modality.ts` / `coverage.ts` is a pure,
synchronous function over `(data, ...)` — testable without a database.

**Server-action writes.** The browser never talks to Supabase; client
components call actions in `src/lib/actions/`. Foreign keys into reference
data are plain text in SQL, validated against the TS unions in
`src/lib/validate.ts` before every insert; form parsing lives in
`src/lib/forms.ts` and JSON API bodies in `src/lib/api-bodies.ts`.

**Honest measurements.** Loads carry a precision (`exact` / `approximate` /
`ordinal`); hip-band work has no pound value and is tracked by band rank and
reps, never folded into lb totals. Per-set `modalityId` records mid-session
implement switches faithfully. See `src/lib/types.ts` for the model and its
reasoning.
