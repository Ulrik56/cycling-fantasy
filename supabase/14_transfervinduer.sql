-- Transfervinduer: 7 dage før hver grand tour kan et hold bytte op til 3 ryttere.
-- Værdi = pris (2026-point) + point kørt ind i sæsonen. Salg giver 95 %. Skift gælder med det samme og er bindende.
create table public.transfer_windows (
  id bigint generated always as identity primary key,
  season int not null references public.seasons (year),
  name text not null check (length(name) between 2 and 40),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  check (closes_at > opens_at),
  unique (season, name)
);
-- Løbenes datoer er fra UCI's kalender: Giro 8. maj, Tour 2. juli, Vuelta 4. september.
insert into public.transfer_windows (season, name, opens_at, closes_at) values
  (2027, 'Giro d''Italia', '2027-05-01 00:00 Europe/Copenhagen', '2027-05-08 00:00 Europe/Copenhagen'),
  (2027, 'Tour de France', '2027-06-25 00:00 Europe/Copenhagen', '2027-07-02 00:00 Europe/Copenhagen'),
  (2027, 'Vuelta a España', '2027-08-28 00:00 Europe/Copenhagen', '2027-09-04 00:00 Europe/Copenhagen');

create table public.transfers (
  id bigint generated always as identity primary key,
  window_id bigint not null references public.transfer_windows (id),
  team_id bigint not null references public.teams (id) on delete cascade,
  rider_id bigint not null references public.riders (id),
  kind text not null check (kind in ('ud', 'ind')),
  value numeric(10, 2) not null,   -- rytterens værdi på tidspunktet
  amount numeric(10, 2) not null,  -- det, holdets saldo ændrede sig med
  created_at timestamptz not null default now()
);
create index transfers_team on public.transfers (team_id, window_id);
create index transfers_rider on public.transfers (rider_id);

alter table public.transfer_windows enable row level security;
alter table public.transfers enable row level security;
revoke all on public.transfer_windows, public.transfers from anon, authenticated;
grant select on public.transfer_windows, public.transfers to authenticated;
create policy "medlemmer ser vinduer" on public.transfer_windows for select to authenticated using ((select private.is_member()));
create policy "medlemmer ser skift" on public.transfers for select to authenticated using ((select private.is_member()));

-- Saldo = budget - holdets oprindelige pris + alle senere skift.
-- Det oprindelige hold er det nuværende, plus dem der er solgt, minus dem der er købt.
create function private.team_cash(p_team bigint) returns numeric
language sql stable security definer set search_path = '' as $$
  select s.budget
    - coalesce((select sum(r.price) from public.team_riders tr join public.riders r on r.id = tr.rider_id where tr.team_id = t.id), 0)
    - coalesce((select sum(case x.kind when 'ud' then r.price else -r.price end) from public.transfers x join public.riders r on r.id = x.rider_id where x.team_id = t.id), 0)
    + coalesce((select sum(x.amount) from public.transfers x where x.team_id = t.id), 0)
  from public.teams t join public.seasons s on s.year = t.season where t.id = p_team;
$$;

create function private.rider_values(p_season int, p_riders bigint[]) returns table (rider_id bigint, value numeric)
language sql stable security definer set search_path = '' as $$
  select r.id, greatest(0, r.price + coalesce(p.points, 0))::numeric(10, 2)
  from public.riders r left join public.cyclist_season_points p on p.cyclist_id = r.cyclist_id and p.year = p_season
  where r.season = p_season and r.id = any (p_riders);
$$;

-- Hvor står mit hold lige nu? Serverens ur afgør, om vinduet er åbent.
create function public.transfer_status(p_season int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t public.teams; w public.transfer_windows;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  select * into t from public.teams where season = p_season and user_id = auth.uid();
  select * into w from public.transfer_windows where season = p_season and now() >= opens_at and now() < closes_at
    and now() >= (select deadline from public.seasons where year = p_season) order by opens_at limit 1;
  return jsonb_build_object('open', w.id, 'cash', private.team_cash(t.id),
    'sold', (select count(*) from public.transfers where team_id = t.id and window_id = w.id and kind = 'ud'),
    'bought', (select count(*) from public.transfers where team_id = t.id and window_id = w.id and kind = 'ind'));
end $$;

-- p_cash er den saldo, spilleren har set og sagt ja til. Er værdierne opdateret imens, stopper vi.
create function public.make_transfer(p_season int, p_out bigint[], p_in bigint[], p_cash numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare s public.seasons; t public.teams; w public.transfer_windows; v_out bigint[]; v_in bigint[]; v_size int; v_cash numeric;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  select * into s from public.seasons where year = p_season;
  select * into t from public.teams where season = p_season and user_id = auth.uid() for update;
  if t.id is null then raise exception 'Du har ikke et hold i denne sæson.'; end if;
  select * into w from public.transfer_windows where season = p_season and now() >= opens_at and now() < closes_at order by opens_at limit 1;
  if w.id is null or now() < s.deadline then raise exception 'Transfervinduet er lukket.'; end if;

  select coalesce(array_agg(distinct x), '{}') into v_out from unnest(p_out) x;
  select coalesce(array_agg(distinct x), '{}') into v_in from unnest(p_in) x;
  if cardinality(v_out) + cardinality(v_in) = 0 then raise exception 'Vælg mindst én rytter.'; end if;
  if v_out && v_in then raise exception 'Du kan ikke sælge og købe den samme rytter på én gang.'; end if;
  if (select count(*) from public.team_riders where team_id = t.id and rider_id = any (v_out)) <> cardinality(v_out) then
    raise exception 'En af rytterne, du vil sælge, er ikke på dit hold.';
  end if;
  if exists (select 1 from public.team_riders where team_id = t.id and rider_id = any (v_in)) then
    raise exception 'En af rytterne, du vil købe, er allerede på dit hold.';
  end if;
  if (select count(*) from public.riders where season = p_season and id = any (v_in)) <> cardinality(v_in) then
    raise exception 'En af rytterne findes ikke i denne sæson.';
  end if;
  if (select count(*) from public.transfers where team_id = t.id and window_id = w.id and kind = 'ud') + cardinality(v_out) > 3
     or (select count(*) from public.transfers where team_id = t.id and window_id = w.id and kind = 'ind') + cardinality(v_in) > 3 then
    raise exception 'Du kan højst sælge 3 og købe 3 ryttere i et transfervindue.';
  end if;
  select count(*) - cardinality(v_out) + cardinality(v_in) into v_size from public.team_riders where team_id = t.id;
  if v_size <> s.team_size then raise exception 'Holdet skal have % ryttere efter skiftet. Nu ville det få %.', s.team_size, v_size; end if;

  v_cash := private.team_cash(t.id)
    + coalesce((select sum(round(value * 0.95, 2)) from private.rider_values(p_season, v_out)), 0)
    - coalesce((select sum(value) from private.rider_values(p_season, v_in)), 0);
  if v_cash is distinct from round(p_cash, 2) then raise exception 'Rytternes værdi er lige blevet opdateret. Se beløbet igennem, og prøv igen.'; end if;
  if v_cash < 0 then raise exception 'Du mangler % point til skiftet.', -v_cash; end if;

  insert into public.transfers (window_id, team_id, rider_id, kind, value, amount)
    select w.id, t.id, rider_id, 'ud', value, round(value * 0.95, 2) from private.rider_values(p_season, v_out)
    union all select w.id, t.id, rider_id, 'ind', value, -value from private.rider_values(p_season, v_in);
  delete from public.team_riders where team_id = t.id and rider_id = any (v_out);
  insert into public.team_riders (team_id, rider_id) select t.id, x from unnest(v_in) x;
  update public.teams set is_complete = true, updated_at = now() where id = t.id;
  return v_cash;
end $$;

create function public.admin_set_window(p_id bigint, p_opens timestamptz, p_closes timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Kun for administratorer.'; end if;
  if p_closes <= p_opens then raise exception 'Vinduet skal lukke, efter det er åbnet.'; end if;
  if exists (select 1 from public.transfer_windows o join public.transfer_windows m on m.id = p_id and o.season = m.season and o.id <> m.id
             where o.opens_at < p_closes and o.closes_at > p_opens) then
    raise exception 'Vinduet overlapper et andet transfervindue.';
  end if;
  update public.transfer_windows set opens_at = p_opens, closes_at = p_closes where id = p_id;
  if not found then raise exception 'Vinduet findes ikke.'; end if;
end $$;

revoke all on function private.team_cash(bigint), private.rider_values(int, bigint[]) from public, anon, authenticated;
revoke all on function public.transfer_status(int), public.make_transfer(int, bigint[], bigint[], numeric),
  public.admin_set_window(bigint, timestamptz, timestamptz) from public, anon;
grant execute on function public.transfer_status(int), public.make_transfer(int, bigint[], bigint[], numeric),
  public.admin_set_window(bigint, timestamptz, timestamptz) to authenticated;

-- Med i backuppen
do $$ declare d text; a text;
begin
  select pg_get_functiondef('private.backup_order(text)'::regprocedure) into d;
  a := 'when ''public.leagues'' then ''id''';
  if position(a in d) = 0 then raise exception 'backup_order ser anderledes ud'; end if;
  execute replace(d, a, 'when ''public.transfer_windows'' then ''id'' when ''public.transfers'' then ''id'' ' || a);
  select pg_get_functiondef('private.restore_table(text,jsonb)'::regprocedure) into d;
  a := '''public.leagues'', ''public.reports''';
  if position(a in d) = 0 then raise exception 'restore_table ser anderledes ud'; end if;
  execute replace(d, a, '''public.leagues'', ''public.transfer_windows'', ''public.transfers'', ''public.reports''');
end $$;
