-- Blood pressure (2026-12-08). Idempotent: safe to run more than once in the Supabase
-- SQL editor. schema.sql already includes this for fresh installs; run this
-- file only on a database created before it. Needs the clients table.
-- Until it runs, the app still works: the Log tab shows a note
-- where blood pressure would be, and saving a reading asks for this file.

-- Blood pressure readings. time_of_day is the gym's wall clock (no zone),
-- like every date column here; null when the time wasn't noted.
create table if not exists bp_readings (
  id text primary key,
  client_id text not null,
  date date not null,
  time_of_day time,
  systolic int not null,
  diastolic int not null,
  pulse int,
  notes text not null default '',
  constraint bp_readings_values_check check (
    systolic between 50 and 300
    and diastolic between 20 and 200
    and diastolic < systolic
    and (pulse is null or pulse between 20 and 250))
);
create index if not exists bp_readings_client_idx on bp_readings (client_id, date);

-- Every client_id references a real person (added only if missing).
create or replace function pg_temp.add_constraint(t regclass, c text, def text)
returns void language plpgsql as $$
begin
  if not exists (select 1 from pg_constraint where conrelid = t and conname = c) then
    execute format('alter table %s add constraint %I %s', t, c, def);
  end if;
end $$;

select pg_temp.add_constraint('bp_readings', 'bp_readings_client_fk', 'foreign key (client_id) references clients(id)');

alter table bp_readings enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'bp_readings' and policyname = 'anon_all') then
    create policy anon_all on bp_readings for all to anon, authenticated using (true) with check (true);
  end if;
end $$;

notify pgrst, 'reload schema';
