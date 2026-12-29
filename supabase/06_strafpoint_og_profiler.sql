-- Strafpoint fra UCI trækkes fra, og spillere kan hente en rytterprofil.

alter table private.uci_ranking add column sanctions numeric(10, 2) not null default 0;

-- UCI viser kun rytterens samlede strafpoint, ikke datoen. Vi gemmer derfor stigningen fra rangliste til rangliste.
create table private.penalties (
  moment_id bigint not null,
  cyclist_id bigint not null references public.cyclists (id),
  year int not null,
  points numeric(10, 2) not null,
  primary key (moment_id, cyclist_id)
);
create index penalties_cyclist on private.penalties (cyclist_id, year);
alter table private.penalties enable row level security;

create function public.import_sanctions(p_moment bigint, p_date date, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_prev bigint; n int;
begin
  update private.uci_ranking u set sanctions = x.sanctions
    from jsonb_to_recordset(p_rows) as x (uci_id bigint, sanctions numeric)
    where u.moment_id = p_moment and u.uci_id = x.uci_id;
  -- Første rangliste med strafpoint er 208785 (29. december 2026). Den rummer hele 2026.
  if p_moment < 208785 then return 0; end if;
  select max(moment_id) into v_prev from private.uci_ranking where moment_id >= 208785 and moment_id < p_moment;
  insert into private.penalties (moment_id, cyclist_id, year, points)
    select p_moment, c.id, extract(year from p_date)::int, u.sanctions - coalesce(o.sanctions, 0)
    from private.uci_ranking u
    join public.cyclists c on c.uci_id = u.uci_id
    left join private.uci_ranking o on o.moment_id = v_prev and o.uci_id = u.uci_id
    where u.moment_id = p_moment and u.sanctions > coalesce(o.sanctions, 0)
  on conflict (moment_id, cyclist_id) do update set year = excluded.year, points = excluded.points;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.import_sanctions(bigint, date, jsonb) from public, anon, authenticated;
grant execute on function public.import_sanctions(bigint, date, jsonb) to service_role;

-- points = det, der tæller i spillet: indkørte point minus strafpoint.
create or replace view public.cyclist_season_points with (security_invoker = true) as
  select e.cyclist_id, e.year, e.earned - coalesce(p.penalty, 0) as points,
         e.earned, coalesce(p.penalty, 0) as penalty
  from (select r.cyclist_id, extract(year from s.stage_date)::int as year, sum(r.points) as earned
        from public.results r join public.stages s on s.id = r.stage_id
        where r.cyclist_id is not null and r.points <> 0 group by 1, 2) e
  left join (select cyclist_id, year, sum(points) as penalty from private.penalties group by 1, 2) p
    on p.cyclist_id = e.cyclist_id and p.year = e.year;

-- Spillere må se, hvilket hold en rytter kører for.
grant select on public.squads to authenticated;
create policy "medlemmer ser trupper" on public.squads for select to authenticated using ((select private.is_member()));

-- Alt til én rytterprofil i ét kald.
create function public.get_cyclist(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  with res as (
    select ra.id as race_id, ra.name as race, ra.class, s.name as stage, s.stage_date as date,
           r.classification, r.rank, r.status, r.points, r.result, r.sort, s.id as stage_id,
           extract(year from s.stage_date)::int as year,
           ra.class like '2.%' as stage_race,
           -- Et resultat for rytteren selv: ikke holdtidskørsel og ikke stilling undervejs
           r.classification in ('Stage Classification', 'General Classification')
             and s.name not ilike '%relay%' and (select count(*) from public.results o where o.stage_id = r.stage_id
               and o.classification = r.classification and o.rank = r.rank) <= 3 as own
    from public.results r
    join public.stages s on s.id = r.stage_id
    join public.races ra on ra.id = s.race_id
    where r.cyclist_id = p_id and s.stage_date >= date '2026-01-01')
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'birth_date', c.birth_date, 'nation', c.nation,
    'squads', coalesce((select jsonb_agg(jsonb_build_object('season', q.season, 'team', q.team_name, 'neo', q.neo)
                order by q.season desc) from public.squads q where q.cyclist_id = c.id), '[]'),
    'years', coalesce((select jsonb_agg(jsonb_build_object('year', y.year,
        'points', coalesce(p.points, 0), 'penalty', coalesce(p.penalty, 0),
        'days', y.days, 'wins', y.wins, 'podiums', y.podiums) order by y.year desc)
      from (select year,
              count(*) filter (where coalesce(status, '') <> 'DNS' and (classification = 'Stage Classification'
                or (classification = 'General Classification' and not stage_race))) as days,
              count(*) filter (where own and rank = 1) as wins,
              count(*) filter (where own and rank <= 3) as podiums
            from res group by year) y
      left join public.cyclist_season_points p on p.cyclist_id = c.id and p.year = y.year), '[]'),
    'results', coalesce((select jsonb_agg(to_jsonb(r) - 'sort' order by r.date desc, r.race_id, r.stage_id desc) from res r), '[]'))
  into v from public.cyclists c where c.id = p_id;
  return v;
end $$;
revoke all on function public.get_cyclist(bigint) from public, anon;
grant execute on function public.get_cyclist(bigint) to authenticated;
