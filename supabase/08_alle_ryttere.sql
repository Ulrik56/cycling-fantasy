-- Spillet omfatter alle, der ikke er stoppet, og som enten
--   er på et WorldTeam eller ProTeam i sæsonen, var det året før, eller scorede mindst 100 UCI-point året før.
-- Stoppede ryttere: cyclists.retired_on, udfyldt fra Ulriks liste (private.retired) ved fødselsdato og navn.
-- Ulriks liste over stoppede ryttere.
create table if not exists private.retired (name text, birth_date date, retired_on date, primary key (name, birth_date));
alter table private.retired enable row level security;
alter table public.cyclists add column if not exists retired_on date;

alter table public.riders
  add column team text, add column nation text,
  add column neo boolean not null default false,
  add column registered boolean not null default true;  -- false = holdet er fra året før

create or replace view private.rider_prices as
  with pool as (
    select s.year as season, c.id as cyclist_id,
           c.name || case when count(*) over (partition by s.year, c.name) > 1  -- fx to CEPEDA Jefferson
             then ' (f. ' || extract(year from c.birth_date)::int || ')' else '' end as name,
           c.nation, c.team_name, coalesce(p.points, 0) as points,
           now_q.team_name as now_team, coalesce(now_q.neo, false) as neo, old_q.team_name as old_team
    from public.seasons s
    cross join public.cyclists c
    left join public.squads now_q on now_q.season = s.year and now_q.cyclist_id = c.id
    left join public.squads old_q on old_q.season = s.year - 1 and old_q.cyclist_id = c.id
    left join public.cyclist_season_points p on p.cyclist_id = c.id and p.year = s.year - 1
    where c.retired_on is null and c.uci_id is not null
      and (now_q.cyclist_id is not null or old_q.cyclist_id is not null or p.points >= 100))
  select season, cyclist_id, name, coalesce(now_team, old_team, team_name) as team_name, neo, points,
         greatest(100, round(points))::int as price, nation, now_team is not null as registered
  from pool;

create or replace function private.update_prices(p_season int) returns jsonb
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
  update public.riders r set team = p.team_name, nation = p.nation, neo = p.neo, registered = p.registered
    from private.rider_prices p
    where r.season = p_season and p.season = p_season and r.cyclist_id = p.cyclist_id
      and (r.team, r.nation, r.neo, r.registered) is distinct from (p.team_name, p.nation, p.neo, p.registered);
  insert into public.riders (season, name, price, cyclist_id, team, nation, neo, registered)
    select p.season, p.name, p.price, p.cyclist_id, p.team_name, p.nation, p.neo, p.registered
    from private.rider_prices p
    where p.season = p_season
      and not exists (select 1 from public.riders r where r.season = p_season and r.cyclist_id = p.cyclist_id)
  on conflict (season, name) do nothing;
  get diagnostics v_new = row_count;
  return jsonb_build_object('new', v_new, 'changed', v_changed);
end $$;

-- RAMIREZ Mateo har to UCI-ID'er. Id 17335 samles i 875 (se SAME i uci-import).
update public.squads set cyclist_id = 875 where cyclist_id = 17335;
update public.riders set cyclist_id = 875 where cyclist_id = 17335;
update public.cyclists set uci_id = null, name = 'DUBLET ' || name, needs_review = true where id = 17335;
update public.results set cyclist_id = 875 where cyclist_id is null and rider_name = 'RAMIREZ Mateo';
