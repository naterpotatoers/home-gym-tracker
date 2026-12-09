# Program review: the new leg developer in Vivica's Glute Focus, 2026-12-06

This follows `2026-12-01-hyper-pro.md` and covers one change. Nate got the current Freak Athlete Leg Developer Attachment and asked to put it into Vivica's program.

It is a coach + PT note made with the `program-review` skill. The numbers come from its digest of live data (8 weeks to Dec 6). Coverage is the app's "weighted sets" (sets × score / 10), which is a model, not a measurement.

> Not medical advice. Pain is coached around with a pain-monitoring rule;
> red flags go to a clinician.

## Headline

1. **Applied: a prone leg curl, 2×10–15.** It goes in as row 11 of *Lower — Glute Focus*, right before the back extension. It's the first knee-flexion hamstring work in her program. Every hamstring row she had (hip thrust, RDL, back extension) was hip extension.
2. **Cost:** 2 sets and about 4 minutes. Working sets go from 26 to 28, and the estimate from ~59 to ~63 min.
3. **Not now: the leg extension.** It's the attachment's other move. Revisit it at the week-8 review, or sooner if the Bulgarians become step-ups.
4. **Nothing urgent.** Her 11-09 ankle note is still the only pain note. The curl pad sits clear of the ankle (see the row notes).

## What the attachment changes in the app

Nothing. The current attachment does the same two leg moves as the original one: a prone leg curl (12 pad positions) and a seated leg extension (4 pad heights). It has a single horn that takes as many plates as fit, so plates don't go on in pairs (Nate confirmed this the same day). The catalog already has both moves as `machine` variants (`hyper_pro` + `leg_developer` + `plates`), and the `machine` modality's 2.5 lb step (`weightStep` in `src/lib/loading.ts`) is right.

## Vivica: Glute Focus (week 2 of 8)

**Should change, applied: add a prone leg curl** [RCT / imaging + rubric §2]
- **Why it fits:** the program's priority is glutes and hamstrings. The hamstrings do two jobs, extending the hip and bending the knee, and her program only loaded the first. Training each one grows different parts of the muscle. Bourne 2017 found the 45° hip extension mostly grew the long head of biceps femoris, while the Nordic, a knee-flexion move, mostly grew semitendinosus [RCT / imaging]. Knee flexion is also the only way to train the short head of biceps femoris, which hinges can't reach [EMG / anatomy]. AthleanX's posterior-chain emphasis says the same thing [influence].
- **Honest limit:** Maeo 2021 found seated leg curls grew the hamstrings more than prone ones, because the hamstrings are worked at a longer length [RCT]. The leg developer only does prone curls, but a prone curl still beats no knee flexion. Her RDL and back extension already cover the long-length hip work.
- **Coverage per session:** hamstrings 7.1 → 8.5 (solid). Calves 0.6 → 1.0, from the curl's small calf share; it doesn't load the ankle. Glutes stay at 11.8.
- **Placement:** last two rows, curl then back extension, so the Hyper is set up once for Vivica. Nate does his Nordics earlier on Monday (Lift A, row 6), then the leg developer goes on for her curl. Then it comes off and the bench goes to 45°.
- **Ankle (PT):** the pad sits on the lower calf, above the Achilles. Her 11-09 pain came during a loaded calf raise, and a curl doesn't load the ankle that way. If the pad presses on the ankle or the Achilles, move it up a notch. Pain rule: ≤5/10 during and settled by the next morning is fine; worse means drop the load.
- **Reps:** 10–15, within Nate's cap of 15 reps for most of her rows. She progresses by load: 2.5 lb once every set reaches 15.

**Consider, later: seated leg extension** [EMG / consensus]
- Her quads are light at 4.9, but this is a one-day glute program, so that's acceptable. The Bulgarian is her knee-dominant work.
- Add `seated_leg_extension` (machine) 2×10–15 at RIR 1 if any of these happens:
  - she swaps the Bulgarians for step-ups (the 11-30 note);
  - quads still read light at the mid-January review;
  - she wants it.
- Put it next to the curl so the attachment goes on once.

## Build sheet (applied 2026-12-06 via `POST /api/v1/routines/r_lower_glute_focus_3bee/rows`, at 11)

- **Exercise:** `prone_leg_curl` (machine), bilateral
- **Prescription:** 2×10–15, rest 60 s, RIR 1
- **Notes:** "Leg developer, curl setting, before the back extensions (then set the bench to 45°). Pad on the lower calf, just above the Achilles; ankle complains → move it up a notch. Hips pressed into the pad, curl the heels to the glutes, 3 s down. Start with the horn empty or 2.5 lb. All sets at 15 → +2.5 lb."
- **Verified** by re-running the digest: 12 exercises, 28 working sets, est. ~63 min. The back extension is now row 12.

## Follow-up, same day (applied)

Vivica trained today, Sunday 12-06, with Nate, because both are busy Monday. That's a one-off and needs no program change; her next session is Monday 12-14.

**Push-ups → dumbbell bench press (row 7)** [consensus]
- **What the logs show:** push-ups at 12, 6, 6. The first set took most of what she had, and she dislikes them.
- **Why the dumbbell bench press:** it starts lighter than a push-up (a pair of 10s), it goes up in 5 lb steps, and it works the chest through a full range. It also uses the same flat bench as her single-arm row, so superset A stays row → press → face pull with no setup change. She'll do more of something she likes.
- **Prescription:** 3×8–12, rest 60 s, RIR 2 (a beginner, so 2), superset A.
- **Notes:** "Flat bench, the same one as the row. Start with the 10s; set 1 is an easy 12 → 15s for sets 2–3. Shoulder blades pinned, feet flat, lower until the dumbbells reach chest level, press up. All 3 sets at 12 → next pair."
- **Coverage per session:**
  - Mid chest 2.7 → 3.0, upper chest 0 → 1.2, lower chest 0 → 1.8.
  - Rotator cuff 1.4 → 2.9.
  - Serratus 1.5 → 0.9 and abs 4.2 → 2.7, because the push-up's plank and closed-chain work go away.

**Leg curl: the calves took over (row 11 notes)** [consensus]
- **What happened:** her first curls were 10 lb × 15 and 15 lb × 15, and she said her calves did all the work.
- **Why:** the calf muscle (gastrocnemius) also bends the knee. With the toes pulled up it's stretched and can help a lot, and a pad sitting on the calf makes her feel it there.
- **Fix:**
  - put the pad just above the heels, below the calf muscle;
  - point the toes and keep the feet relaxed, which shortens the calf so it can't help as much;
  - stay at 15 lb until she feels it in the hamstrings, then go back to +2.5 lb at 15 reps.
- **Evidence:** this is standard coaching practice. EMG studies on ankle position during leg curls disagree, so tag it [consensus], not [EMG].
- **Ankle (PT):** she has no pain note. If the pad presses on the ankle or Achilles, move it up a notch (it's in the row note).

## Evidence

- Bourne et al. 2017, *Br J Sports Med*: Nordic vs 45° hip extension, different hamstring adaptations [RCT / imaging].
- Maeo et al. 2021, *Med Sci Sports Exerc*: seated vs prone leg curl; more hamstring growth at longer muscle lengths [RCT].
- Silbernagel et al. 2007: pain-monitoring model [RCT].
- Further sources: `.claude/skills/program-review/references/coaching-lens.md`, `docs/pt-exercise-references.md`.
