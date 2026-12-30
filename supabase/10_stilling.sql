-- Stillingen: point pr. rytter i sæsonen og fremgangen siden i går.

-- Strafpoint tæller også for en rytter, der endnu ikke har kørt point ind i år.
create or replace view public.cyclist_season_points with (security_invoker = true) as
  select coalesce(e.cyclist_id, p.cyclist_id) as cyclist_id, coalesce(e.year, p.year) as year,
         coalesce(e.earned, 0) - coalesce(p.penalty, 0) as points,
         coalesce(e.earned, 0) as earned, coalesce(p.penalty, 0) as penalty
  from (select r.cyclist_id, extract(year from s.stage_date)::int as year, sum(r.points) as earned
        from public.results r join public.stages s on s.id = r.stage_id
        where r.cyclist_id is not null and r.points <> 0 group by 1, 2) e
  full join (select cyclist_id, year, sum(points) as penalty from private.penalties group by 1, 2) p
    on p.cyclist_id = e.cyclist_id and p.year = e.year;

-- Rytternes point, lige før aftenens nye resultater hentes. Kun den seneste måling gemmes.
create table private.points_before (
  season int not null,
  cyclist_id bigint not null references public.cyclists (id) on delete cascade,
  points numeric(10, 2) not null,
  taken_at timestamptz not null default now(),
  primary key (season, cyclist_id)
);
alter table private.points_before enable row level security;

create function private.remember_points(p_season int) returns void
language sql security definer set search_path = '' as $$
  insert into private.points_before (season, cyclist_id, points)
    select p_season, r.cyclist_id, max(coalesce(p.points, 0))
    from public.riders r
    left join public.cyclist_season_points p on p.cyclist_id = r.cyclist_id and p.year = p_season
    where r.season = p_season and r.cyclist_id is not null group by r.cyclist_id
  on conflict (season, cyclist_id) do update set points = excluded.points, taken_at = excluded.taken_at;
$$;
revoke all on function private.remember_points(int) from public, anon, authenticated;

-- Point for alle spillets ryttere. Holdene lægges sammen i browseren, som først får andres ryttere efter deadline.
create function public.get_rider_points(p_season int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  return jsonb_build_object(
    'updated', (select max(updated_at) from private.import_queue where status = 'done'),
    'riders', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'points', coalesce(p.points, 0),
        'penalty', coalesce(p.penalty, 0), 'gain', coalesce(p.points, 0) - coalesce(b.points, 0)))
      from public.riders r
      left join public.cyclist_season_points p on p.cyclist_id = r.cyclist_id and p.year = p_season
      left join private.points_before b on b.cyclist_id = r.cyclist_id and b.season = p_season
      where r.season = p_season and (p.points is not null or b.points <> 0)), '[]'));
end $$;
revoke all on function public.get_rider_points(int) from public, anon;
grant execute on function public.get_rider_points(int) to authenticated;

-- Fem minutter før aftenens opdatering (20.30 UTC).
select cron.schedule('point-foer-opdatering', '25 20 * * *', $$select private.remember_points(2027)$$);
