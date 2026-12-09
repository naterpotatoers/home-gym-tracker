-- Drop fill_exercise_cues (2026-12-08). OPTIONAL and idempotent: safe to run
-- more than once in the Supabase SQL editor, and safe never to run.
--
-- 2026-11-18-exercise-cues.sql created this function for a "Fill cues" button
-- at /exercises that no longer exists. Nothing in the app calls it and
-- schema.sql never had it, so a fresh install is already without it.
drop function if exists fill_exercise_cues(jsonb);

notify pgrst, 'reload schema';
