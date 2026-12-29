-- Officielle trupper pr. sæson (WorldTeams og ProTeams) og priser ud fra sidste års UCI-point.

create table public.squads (
  season int not null,
  cyclist_id bigint not null references public.cyclists (id),
  team_code text not null,
  team_name text not null,
  team_type text not null,                 -- WTT = WorldTeam, PRT = ProTeam
  neo boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (season, cyclist_id)
);
create index squads_cyclist on public.squads (cyclist_id);
alter table public.squads enable row level security;
revoke all on public.squads from anon, authenticated;

create function public.import_squads(p_season int, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform pg_advisory_xact_lock(7201);
  -- Ryttere, vi kun kendte fra et resultat, får nu deres UCI-ID.
  update public.cyclists c set uci_id = x.uci_id, needs_review = false
    from jsonb_to_recordset(p_rows) as x (uci_id bigint, name text, birth_date date)
    where c.uci_id is null and c.name_key = upper(x.name) and c.birth_date = x.birth_date
      and not exists (select 1 from public.cyclists o where o.uci_id = x.uci_id);
  insert into public.cyclists (uci_id, name, birth_date, nation, team_code, team_name)
    select x.uci_id, x.name, x.birth_date, x.nation, x.team_code, x.team_name
    from jsonb_to_recordset(p_rows) as x
      (uci_id bigint, name text, birth_date date, nation text, team_code text, team_name text)
  on conflict (uci_id) do nothing;
  insert into public.squads (season, cyclist_id, team_code, team_name, team_type, neo)
    select p_season, c.id, x.team_code, x.team_name, x.team_type, x.neo
    from jsonb_to_recordset(p_rows) as x
      (uci_id bigint, team_code text, team_name text, team_type text, neo boolean)
    join public.cyclists c on c.uci_id = x.uci_id
  on conflict (season, cyclist_id) do update set team_code = excluded.team_code,
    team_name = excluded.team_name, team_type = excluded.team_type, neo = excluded.neo, updated_at = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.import_squads(int, jsonb) from public, anon, authenticated;
grant execute on function public.import_squads(int, jsonb) to service_role;

-- Pris = UCI-point i kalenderåret før, afrundet til helt tal, dog mindst 100.
create view private.rider_prices as
  select q.season, c.id as cyclist_id, c.name, q.team_name, q.neo, coalesce(p.points, 0) as points,
         greatest(100, round(coalesce(p.points, 0)))::int as price
  from public.squads q
  join public.cyclists c on c.id = q.cyclist_id
  left join public.cyclist_season_points p on p.cyclist_id = c.id and p.year = q.season - 1;

-- Lægger rytterne ind i spillet. Kan køres igen. Ryttere, som nogen har valgt, ændrer ikke pris.
create function private.update_prices(p_season int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_new int; v_changed int;
begin
  if now() >= (select deadline from public.seasons where year = p_season) then
    raise exception 'Deadline er passeret. Priserne er låst.';
  end if;
  update public.riders r set price = p.price
    from private.rider_prices p
    where r.season = p_season and p.season = p_season and r.cyclist_id = p.cyclist_id and r.price <> p.price
      and not exists (select 1 from public.team_riders t where t.rider_id = r.id);
  get diagnostics v_changed = row_count;
  insert into public.riders (season, name, price, cyclist_id)
    select p.season, p.name, p.price, p.cyclist_id from private.rider_prices p
    where p.season = p_season
      and not exists (select 1 from public.riders r where r.season = p_season and r.cyclist_id = p.cyclist_id);
  get diagnostics v_new = row_count;
  return jsonb_build_object('new', v_new, 'changed', v_changed);
end $$;
revoke all on function private.update_prices(int) from public, anon, authenticated;
revoke all on private.rider_prices from public, anon, authenticated;
