-- Rytterdatabase: ryttere, løb, etaper og resultater hentet fra UCI DataRide.
-- Tilføjer kun nyt. Spillets tabeller fra 01 er uændrede, bortset fra kolonnen riders.cyclist_id.
-- Ingen spillere kan læse de nye tabeller endnu. Det åbnes først, når tallene er kontrolleret.

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Selve rytteren, på tværs af sæsoner. (public.riders er rytteren i spillet i én sæson, med pris.)
create table public.cyclists (
  id bigint generated always as identity primary key,
  uci_id bigint unique,                    -- mangler, hvis rytteren kun er set i et resultat
  name text not null,                      -- UCI's form: EFTERNAVN Fornavn
  name_key text not null generated always as (upper(name)) stored,
  birth_date date,
  nation text,
  team_code text,
  team_name text,
  image_url text,
  needs_review boolean not null default false,
  updated_at timestamptz not null default now()
);
create index cyclists_match on public.cyclists (name_key, birth_date);

create table public.races (
  id bigint primary key,                   -- UCI's CompetitionId
  uci_season int not null,
  name text not null,
  class text,
  country text,
  start_date date,
  end_date date
);

create table public.stages (
  id bigint primary key,                   -- UCI's Race-id
  race_id bigint not null references public.races (id) on delete cascade,
  name text not null,                      -- 'Stage 6', 'Final Classification' ...
  category text,
  stage_date date,
  updated_at timestamptz not null default now()
);
create index stages_race on public.stages (race_id);
create index stages_date on public.stages (stage_date);

create table public.results (
  id bigint generated always as identity primary key,
  stage_id bigint not null references public.stages (id) on delete cascade,
  classification text not null,            -- 'Stage Classification', 'General Classification' ...
  cyclist_id bigint references public.cyclists (id),  -- tom = tvivl om hvem det er
  rider_name text not null,
  team_name text,
  rank int,
  status text,                             -- DNF, DNS, OTL ...
  bib text,
  result text,
  points numeric(8, 2) not null default 0,
  sort int not null
);
create index results_stage on public.results (stage_id);
create index results_cyclist on public.results (cyclist_id);

alter table public.riders add column cyclist_id bigint references public.cyclists (id);
create index riders_cyclist on public.riders (cyclist_id);

-- UCI-point pr. kalenderår: starter af sig selv på 0 den 1. januar.
create view public.cyclist_season_points with (security_invoker = true) as
  select r.cyclist_id, extract(year from s.stage_date)::int as year, sum(r.points) as points
  from public.results r join public.stages s on s.id = r.stage_id
  where r.cyclist_id is not null and r.points <> 0
  group by 1, 2;

create table private.import_queue (
  race_id bigint primary key references public.races (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'running', 'done', 'error')),
  attempts int not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);

-- UCI's egen total pr. rytter. Bruges kun til at kontrollere vores sammentælling.
create table private.uci_ranking (
  moment_id bigint not null, uci_id bigint not null, points numeric(10, 2) not null,
  primary key (moment_id, uci_id)
);
alter table private.import_queue enable row level security;
alter table private.uci_ranking enable row level security;

-- ---------- Funktioner til importen (kun service_role) ----------
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'uci_import_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'uci_import_key');
  end if;
end $$;

create function public.import_check(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_key = (select decrypted_secret from vault.decrypted_secrets
                           where name = 'uci_import_key'), false);
$$;

-- p_newest = false ved gamle ranglister: så overskrives hold og navn ikke.
create function public.import_ranking(p_moment bigint, p_newest boolean, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.cyclists as c (uci_id, name, birth_date, nation, team_code, team_name)
    select x.uci_id, x.name, x.birth_date, x.nation, x.team_code, x.team_name
    from jsonb_to_recordset(p_rows) as x
      (uci_id bigint, name text, birth_date date, nation text, team_code text, team_name text)
  on conflict (uci_id) do update set name = excluded.name, birth_date = excluded.birth_date,
    nation = excluded.nation, team_code = excluded.team_code, team_name = excluded.team_name,
    updated_at = now()
  where p_newest;
  insert into private.uci_ranking (moment_id, uci_id, points)
    select p_moment, x.uci_id, x.points from jsonb_to_recordset(p_rows) as x (uci_id bigint, points numeric)
  on conflict (moment_id, uci_id) do update set points = excluded.points;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.import_calendar(p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into public.races (id, uci_season, name, class, country, start_date, end_date)
    select x.id, x.uci_season, x.name, x.class, x.country, x.start_date, x.end_date
    from jsonb_to_recordset(p_rows) as x
      (id bigint, uci_season int, name text, class text, country text, start_date date, end_date date)
  on conflict (id) do update set name = excluded.name, class = excluded.class,
    country = excluded.country, start_date = excluded.start_date, end_date = excluded.end_date;
  insert into private.import_queue (race_id)
    select (x ->> 'id')::bigint from jsonb_array_elements(p_rows) x
  on conflict (race_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create function public.import_claim() returns bigint
language sql security definer set search_path = '' as $$
  update private.import_queue set status = 'running', attempts = attempts + 1, updated_at = now()
  where race_id = (
    select race_id from private.import_queue
    where status = 'pending'
       or (status = 'error' and attempts < 3)
       or (status = 'running' and attempts < 3 and updated_at < now() - interval '10 minutes')
    order by attempts, race_id desc limit 1 for update skip locked)
  returning race_id;
$$;

create function public.import_finish(p_race bigint, p_error text) returns void
language sql security definer set search_path = '' as $$
  update private.import_queue set status = case when p_error is null then 'done' else 'error' end,
    last_error = p_error, updated_at = now() where race_id = p_race;
$$;

-- Erstatter alle resultater på en etape på én gang, så rettelser hos UCI slår igennem.
create function public.import_stage(p_stage jsonb, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_stage bigint := (p_stage ->> 'id')::bigint; n int;
begin
  -- To importer på samme tid må ikke oprette den samme ukendte rytter to gange.
  perform pg_advisory_xact_lock(7201);
  if jsonb_array_length(p_rows) = 0 and exists (select 1 from public.results where stage_id = v_stage) then
    raise exception 'Etape % er tom hos UCI, men har resultater hos os. Beholder vores.', v_stage;
  end if;
  insert into public.stages (id, race_id, name, category, stage_date)
    values (v_stage, (p_stage ->> 'race_id')::bigint, p_stage ->> 'name', p_stage ->> 'category',
            (p_stage ->> 'stage_date')::date)
  on conflict (id) do update set name = excluded.name, category = excluded.category,
    stage_date = excluded.stage_date, updated_at = now();

  -- Ryttere, der ikke står på nogen rangliste, oprettes til manuel godkendelse.
  insert into public.cyclists (name, birth_date, nation, needs_review)
    select distinct on (upper(x.name), x.birth_date) x.name, x.birth_date, x.nation, true
    from jsonb_to_recordset(p_rows) as x (name text, birth_date date, nation text)
    where x.birth_date is not null and not exists (
      select 1 from public.cyclists c where c.name_key = upper(x.name) and c.birth_date = x.birth_date);

  delete from public.results where stage_id = v_stage;
  insert into public.results
      (stage_id, classification, cyclist_id, rider_name, team_name, rank, status, bib, result, points, sort)
    select v_stage, x.classification, m.id, x.name, x.team_name, x.rank, x.status, x.bib, x.result,
           coalesce(x.points, 0), x.sort
    from jsonb_to_recordset(p_rows) as x (classification text, name text, birth_date date, team_name text,
      rank int, status text, bib text, result text, points numeric, sort int)
    left join lateral (   -- kun ét sikkert match tæller. Ellers er feltet tomt.
      select min(c.id) as id from public.cyclists c
      where c.name_key = upper(x.name) and c.birth_date = x.birth_date having count(*) = 1) m on true;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Adgang ----------
alter table public.cyclists enable row level security;
alter table public.races enable row level security;
alter table public.stages enable row level security;
alter table public.results enable row level security;
revoke all on public.cyclists, public.races, public.stages, public.results,
  public.cyclist_season_points from anon, authenticated;

revoke all on function public.import_check(text), public.import_ranking(bigint, boolean, jsonb),
  public.import_calendar(jsonb), public.import_claim(), public.import_finish(bigint, text),
  public.import_stage(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.import_check(text), public.import_ranking(bigint, boolean, jsonb),
  public.import_calendar(jsonb), public.import_claim(), public.import_finish(bigint, text),
  public.import_stage(jsonb, jsonb) to service_role;

-- Starter Edge Function'en uci-import. Nøglen bliver i databasen.
create function private.call_uci_import(p_body jsonb) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://jqeevfaxopfqaevqjzwz.supabase.co/functions/v1/uci-import',
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-import-key',
      (select decrypted_secret from vault.decrypted_secrets where name = 'uci_import_key')),
    timeout_milliseconds := 150000);
$$;
revoke all on function private.call_uci_import(jsonb) from public, anon, authenticated;
