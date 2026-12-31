-- 1) Alarm: hver automatisk hentning skriver, hvornår den sidst lykkedes, og hvad der gik galt.
-- 2) Rytterlisten følger med hele året. Priser er stadig låst ved deadline.
create table private.runs (
  job text primary key,
  title text not null,
  max_hours int not null,          -- så gammel må den seneste gode hentning være
  last_ok timestamptz not null default now(),
  last_error text,
  error_at timestamptz
);
alter table private.runs enable row level security;
revoke all on private.runs from public, anon, authenticated;
-- Aftenens hentninger må fejle én gang, uden at nogen skal forstyrres. now() er et startpunkt.
insert into private.runs (job, title, max_hours) values
  ('calendar', 'Løb fra UCI', 50), ('squads', 'Hold og ryttere fra UCI', 50), ('ranking', 'Rangliste og strafpoint fra UCI', 50),
  ('prices', 'Rytterlisten i spillet', 50), ('loeb', 'Kommende løb og danskere', 30), ('podcasts', 'Podcasts', 50), ('backup', 'Backup', 26);

create function public.log_run(p_job text, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update private.runs set last_ok = case when p_error is null then now() else last_ok end,
    last_error = left(p_error, 300), error_at = case when p_error is null then null else now() end
  where job = p_job;
$$;

-- Én række pr. ting, vi holder øje med. problem er tom, når alt er godt.
create function private.system_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  with checks as (
    select 1 as part, r.title, r.last_ok, case when r.last_ok < now() - make_interval(hours => r.max_hours) then
        'Ikke opdateret siden ' || to_char(r.last_ok at time zone 'Europe/Copenhagen', 'DD.MM.YYYY "kl." HH24.MI') || '.'
        || coalesce(' Fejl: ' || r.last_error, ' Den er slet ikke gået i gang.') end as problem
      from private.runs r
    union all
    select 2, 'Resultater og point', (select max(updated_at) from private.import_queue where status = 'done'),
      coalesce(
        (select count(*) || ' løb kunne ikke hentes: ' || string_agg(l.name, ', ' order by l.start_date desc) || '. Fejl: ' || max(q.last_error)
           from private.import_queue q join public.races l on l.id = q.race_id
           where q.status = 'error' and q.attempts >= 3 having count(*) > 0),
        -- Fra februar til september er der løb hele tiden.
        (select 'Ingen nye resultater siden ' || to_char(max(s.stage_date), 'DD.MM.YYYY') || '.' from public.stages s
           where extract(month from now()) between 2 and 9 having max(s.stage_date) < current_date - 7))
    union all
    select 3, 'Navne på danskere til start', (select updated_at from public.site_content where key = 'loeb'),
      (select 'Navnene mangler ved: ' || string_agg(x ->> 'name', ', ') || '. Cykelkalenderen kan have ændret sin side.'
         from public.site_content c, jsonb_array_elements(c.data) x
         where c.key = 'loeb' and (x ->> 'count')::int > 0 and jsonb_array_length(x -> 'danes') = 0
           and (x ->> 'from')::date <= current_date + 8 and (x ->> 'to')::date >= current_date having count(*) > 0))
  select jsonb_agg(jsonb_build_object('title', title, 'last_ok', last_ok, 'problem', problem) order by problem is null, part, title) from checks;
$$;

create function public.admin_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Kun for administratorer.'; end if;
  return private.system_status();
end $$;

-- Til backup-arkivet på GitHub: siger, at backuppen er hentet, og får status retur. GitHub sender mailen.
create function public.backup_done() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_run('backup');
  return private.system_status();
end $$;

-- Før deadline: som hidtil. Efter deadline: holdskift og nye ryttere kommer med, men ingen eksisterende pris ændres.
create or replace function private.update_prices(p_season int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_new int; v_changed int := 0;
begin
  if now() < (select deadline from public.seasons where year = p_season) then
    update public.riders r set price = p.price
      from private.rider_prices p
      where r.season = p_season and p.season = p_season and r.cyclist_id = p.cyclist_id and r.price <> p.price
        and not exists (select 1 from public.team_riders t where t.rider_id = r.id);
    get diagnostics v_changed = row_count;
  end if;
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
  -- En ny rytters tidligere point skal ikke ligne point fra i går.
  insert into private.points_before (season, cyclist_id, points)
    select p_season, r.cyclist_id, coalesce(max(p.points), 0) from public.riders r
    left join public.cyclist_season_points p on p.cyclist_id = r.cyclist_id and p.year = p_season
    where r.season = p_season and r.cyclist_id is not null
      and not exists (select 1 from private.points_before b where b.season = p_season and b.cyclist_id = r.cyclist_id)
      and now() >= (select deadline from public.seasons where year = p_season)
    group by r.cyclist_id
  on conflict (season, cyclist_id) do nothing;
  perform public.log_run('prices');
  return jsonb_build_object('new', v_new, 'changed', v_changed);
end $$;

-- Kørslen stoppede før ved deadline. Testdatabasen har ingen kørsler.
do $$ begin
  if exists (select 1 from cron.job where jobname = 'uci-natlig-priser') then
    perform cron.schedule('uci-natlig-priser', '0 21 * * *', 'select private.update_prices(2027)');
  end if;
end $$;

revoke all on function private.system_status(), private.update_prices(int) from public, anon, authenticated;
revoke all on function public.log_run(text, text), public.backup_done() from public, anon, authenticated;
grant execute on function public.log_run(text, text), public.backup_done() to service_role;
revoke all on function public.admin_status() from public, anon;
grant execute on function public.admin_status() to authenticated;
