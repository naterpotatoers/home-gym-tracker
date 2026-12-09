-- Walks (2026-12-08). Idempotent: safe to run more than once in the Supabase
-- SQL editor. schema.sql already includes this for fresh installs; run this
-- file only on a database created before it. Needs the clients table.
-- Until it runs, the app still works: the Cardio tab shows a
-- note where walks would be, and saving a walk asks for this file.

-- Walks: their own table, not runs — time first, a distance only when it is
-- known, and never part of running mileage or the Strava/Garmin dedupe.
create table if not exists walks (
  id text primary key,
  client_id text not null,
  date date not null,
  duration_seconds int not null,
  -- Null = not known. The app never estimates it.
  distance_miles double precision,
  -- How it felt: the session check-in's words (sessions.condition).
  felt text,
  notes text not null default '',
  constraint walks_values_check check (
    duration_seconds between 1 and 36000
    and (distance_miles is null or (distance_miles > 0 and distance_miles <= 50))
    and (felt is null or felt in ('rough', 'tired', 'normal', 'good', 'great')))
);
create index if not exists walks_client_idx on walks (client_id, date);

-- Every client_id references a real person (added only if missing).
create or replace function pg_temp.add_constraint(t regclass, c text, def text)
returns void language plpgsql as $$
begin
  if not exists (select 1 from pg_constraint where conrelid = t and conname = c) then
    execute format('alter table %s add constraint %I %s', t, c, def);
  end if;
end $$;

select pg_temp.add_constraint('walks', 'walks_client_fk', 'foreign key (client_id) references clients(id)');

alter table walks enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'walks' and policyname = 'anon_all') then
    create policy anon_all on walks for all to anon, authenticated using (true) with check (true);
  end if;
end $$;

notify pgrst, 'reload schema';
