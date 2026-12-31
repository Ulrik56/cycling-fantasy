-- KUN TESTDATABASEN. Leger, at det er 15. maj 2027: opdigtede resultater, 30 hold, transferskift og kommende løb.
-- Resultaterne er 2026-løbene flyttet et år, hvor rytterne er byttet rundt med nogle, der er omtrent lige så gode.
-- Kan køres igen. Siden viser dagen ud fra TEST_DAY i frontend/src/spil/config.js.
do $$ begin
  if exists (select 1 from cron.job) then raise exception 'Det her ligner live. Stopper.'; end if;
end $$;
select setseed(0.27);

update public.seasons set deadline = '2026-12-30 20:00 Europe/Copenhagen' where year = 2027;
update public.transfer_windows set opens_at = '2027-05-01 00:00 Europe/Copenhagen', closes_at = '2027-05-08 00:00 Europe/Copenhagen' where season = 2027 and name like 'Giro%';

-- Løb og etaper
delete from public.stages where id < 0;
delete from public.races where id < 0;
insert into public.races (id, uci_season, name, class, country, start_date, end_date)
  select -r.id, 477, replace(r.name, '2026', '2027'), r.class, r.country, r.start_date + 365, r.end_date + 365 from public.races r
  where r.start_date between '2026-01-01' and '2026-05-15' and r.id > 0 and exists (select 1 from public.stages s where s.race_id = r.id);
insert into public.stages (id, race_id, name, category, stage_date)
  select -s.id, -s.race_id, s.name, s.category, s.stage_date + 365 from public.stages s join public.races r on r.id = -s.race_id
  where s.stage_date <= '2026-05-15' and not (r.end_date > '2027-05-15' and s.name ilike '%general%');

-- Rytterne byttes rundt inden for hvert løb
create temp table swap on commit drop as
  with base as (
    select distinct s.race_id, x.cyclist_id, coalesce(p.points, 0) as pts
    from public.stages n join public.stages s on s.id = -n.id join public.results x on x.stage_id = s.id
    left join public.cyclist_season_points p on p.cyclist_id = x.cyclist_id and p.year = 2026
    where n.id < 0 and x.cyclist_id is not null),
  a as (select *, row_number() over (partition by race_id order by pts desc, cyclist_id) as rn from base),
  b as (select race_id, cyclist_id, row_number() over (partition by race_id order by rn + random() * (4 + rn * 0.4)) as rn from a)
  select a.race_id, a.cyclist_id as old, b.cyclist_id as new from a join b using (race_id, rn);
insert into public.results (stage_id, classification, cyclist_id, rider_name, team_name, rank, status, result, points, sort)
  select n.id, x.classification, c.id, c.name, q.team_name, x.rank, x.status, x.result, x.points, x.sort
  from public.stages n join public.races r on r.id = n.race_id join public.stages s on s.id = -n.id
  join public.results x on x.stage_id = s.id and (x.points <> 0 or x.rank <= 15)
  join swap w on w.race_id = s.race_id and w.old = x.cyclist_id join public.cyclists c on c.id = w.new
  left join public.squads q on q.cyclist_id = c.id and q.season = 2027
  where n.id < 0 and not (r.end_date > '2027-05-15' and x.classification = 'General Classification');

-- To ryttere med strafpoint
delete from private.penalties where year = 2027;
insert into private.penalties (moment_id, cyclist_id, year, points)
  select 999999, cyclist_id, 2027, 25 from (select p.cyclist_id from public.cyclist_season_points p join public.riders r on r.cyclist_id = p.cyclist_id and r.season = 2027
    where p.year = 2027 and p.points between 150 and 600 order by random() limit 2) z;

-- "Siden i går" = etaperne 15. maj
delete from private.points_before where season = 2027;
insert into private.points_before (season, cyclist_id, points)
  select 2027, r.cyclist_id, coalesce((select sum(x.points) from public.results x join public.stages s on s.id = x.stage_id
      where x.cyclist_id = r.cyclist_id and s.stage_date >= '2027-01-01' and s.stage_date < '2027-05-15'), 0)
    - coalesce((select sum(points) from private.penalties p where p.cyclist_id = r.cyclist_id and p.year = 2027), 0)
  from public.riders r where r.season = 2027 and r.cyclist_id is not null group by r.cyclist_id;

-- 24 nye hold oveni de 6
delete from public.teams where user_id in (select id from auth.users where email like 'maj%@example.com');
delete from auth.users where email like 'maj%@example.com';
create temp table newbie on commit drop as
  select row_number() over () as n, gen_random_uuid() as id, split_part(x, '|', 1) as person, split_part(x, '|', 2) as team from unnest(array[
    'Mikkel H.|Bidon Brothers','Louise K.|Hovedfeltets Helte','Jonas P.|Alpe d''Hold','Camilla R.|Kædereaktionen','Henrik S.|Slipstrømmen','Freja L.|Team Vandbærer',
    'Rasmus T.|Den Røde Lygte','Signe M.|Udbrudskongerne','Thomas B.|Brosten og Bajere','Ida N.|Sadelsårene','Kasper J.|Watt Er Det Nu','Maria F.|Bjergprisen',
    'Peter G.|Sidevind','Nanna D.|Musettebanden','Lars E.|Gammel Vane','Emil V.|Punkteret','Katrine O.|Rosa Drømme','Søren A.|Vejkaptajnen',
    'Julie W.|Klingen er Skarp','Morten C.|Opløbsstrækningen','Astrid Z.|Pavé Piraterne','Niels Ø.|Feltets Bagerste','Sofie U.|Carbon Copy','Anders I.|Hjulsugerne']) x;
insert into auth.users (id, email, is_sso_user, is_anonymous, created_at) select id, 'maj' || n || '@example.com', false, false, now() from newbie;
insert into public.profiles (user_id, display_name) select id, person from newbie;
do $$
declare u record; ids bigint[]; total bigint; t bigint; stars int;
begin
  for u in select * from newbie loop
    for i in 1..2000 loop
      stars := 1 + floor(random() * 3)::int;
      select array_agg(id), sum(price) into ids, total from (
        (select id, price from public.riders where season = 2027 and price > 2300 order by random() limit stars)
        union all
        (select id, price from public.riders where season = 2027 and price <= 2300 order by -ln(1 - random()) / price limit 20 - stars)) z;
      exit when total between 19000 and 20000;
    end loop;
    if total not between 19000 and 20000 then raise exception 'fandt ikke et hold: %', total; end if;
    insert into public.teams (season, user_id, name, is_complete) values (2027, u.id, u.team, true) returning id into t;
    insert into public.team_riders (team_id, rider_id) select t, unnest(ids);
  end loop;
end $$;

-- Skift i vinduet før Giroen for to ud af tre hold
delete from public.transfers x using public.teams t, public.profiles p where t.id = x.team_id and p.user_id = t.user_id and not p.is_admin;
create temp table val on commit drop as
  select r.id, r.price + coalesce(sum(x.points) filter (where s.stage_date < '2027-05-04'), 0) as value, coalesce(sum(x.points) filter (where s.stage_date < '2027-05-04'), 0) as pts
  from public.riders r left join public.results x on x.cyclist_id = r.cyclist_id left join public.stages s on s.id = x.stage_id and s.stage_date >= '2027-01-01'
  where r.season = 2027 group by r.id, r.price;
do $$
declare t record; w bigint; o record; i record; cash numeric; at timestamptz;
begin
  select id into w from public.transfer_windows where season = 2027 and name like 'Giro%';
  for t in select te.id from public.teams te join public.profiles p using (user_id) where te.season = 2027 and not p.is_admin and random() < 0.67 loop
    at := timestamptz '2027-05-01 08:00+02' + random() * interval '6 days 12 hours';
    for k in 1..1 + floor(random() * 3)::int loop
      select v.* into o from val v join public.team_riders tr on tr.rider_id = v.id where tr.team_id = t.id
        and not exists (select 1 from public.transfers x where x.team_id = t.id and x.rider_id = v.id) order by v.pts / (v.value + 200) + random() * 0.15 limit 1;
      cash := private.team_cash(t.id) + round(o.value * 0.95, 2);
      select v.* into i from val v where v.value <= cash and not exists (select 1 from public.team_riders tr where tr.team_id = t.id and tr.rider_id = v.id)
        and not exists (select 1 from public.transfers x where x.team_id = t.id and x.rider_id = v.id) order by v.pts * (0.3 + random()) desc limit 1;
      exit when i.id is null; -- ingen, holdet har råd til
      insert into public.transfers (window_id, team_id, rider_id, kind, value, amount, created_at)
        values (w, t.id, o.id, 'ud', o.value, round(o.value * 0.95, 2), at), (w, t.id, i.id, 'ind', i.value, -i.value, at);
      delete from public.team_riders where team_id = t.id and rider_id = o.id;
      insert into public.team_riders (team_id, rider_id) values (t.id, i.id);
    end loop;
  end loop;
end $$;
update public.transfers x set created_at = '2027-05-03 20:14+02' from public.teams t join public.profiles p using (user_id) where t.id = x.team_id and p.is_admin;

-- Prøveligaen får flere med
insert into public.league_members (league_id, user_id) select l.id, n.id from public.leagues l, newbie n where l.name = 'Prøveligaen' and n.n <= 8 on conflict do nothing;

-- Kommende løb med danskere. Navne kun for løb inden for 10 dage, som på live.
create temp table dane on commit drop as
  select c.id, c.name, random() as r, exists (select 1 from public.results x join public.stages s on s.id = x.stage_id join public.races ra on ra.id = s.race_id
      where x.cyclist_id = c.id and ra.id < 0 and ra.name ilike 'Giro d%Italia%') as giro
  from public.riders ri join public.cyclists c on c.id = ri.cyclist_id where ri.season = 2027 and ri.nation = 'DEN' and ri.registered;
insert into public.site_content (key, data, updated_at)
  select 'loeb', jsonb_agg(jsonb_build_object('name', name, 'country', land, 'url', 'https://cykelkalenderen.dk', 'from', fra, 'to', til, 'count', antal,
      'danes', case when fra <= date '2027-05-25' then (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', d.name) order by d.name), '[]') from
          (select * from dane where giro = (l.name = 'Giro d''Italia') order by md5(l.name || id) limit l.antal) d) else '[]'::jsonb end,
      'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'tv', tv, 'stage', case when til > fra then (g::date - fra + 1
                 - case when l.name = 'Giro d''Italia' then (g::date > date '2027-05-17')::int + (g::date > date '2027-05-24')::int else 0 end) || '. etape' end) order by g)
               from generate_series(fra, til, interval '1 day') g where not (l.name = 'Giro d''Italia' and g::date in ('2027-05-17', '2027-05-24')))) order by fra), '2027-05-15 14:40+00'
  from (select v.name, v.land, v.fra::date as fra, v.til::date as til, v.tv::jsonb as tv,
          case when v.name = 'Giro d''Italia' then (select count(*)::int from dane where giro) else v.antal end as antal from (values
    ('Giro d''Italia', 'ITA', '2027-05-08', '2027-05-30', '["MAX","Eurosport 1"]', 0),
    ('Tour de Hongrie', 'HUN', '2027-05-12', '2027-05-16', '["MAX"]', 3),
    ('Tour du Finistère Pays de Quimper', 'FRA', '2027-05-15', '2027-05-15', '[]', 1),
    ('Boucles de l''Aulne - Châteaulin', 'FRA', '2027-05-16', '2027-05-16', '[]', 0),
    ('Rund um Köln', 'GER', '2027-05-16', '2027-05-16', '["MAX"]', 4),
    ('Classique Dunkerque', 'FRA', '2027-05-18', '2027-05-18', '["MAX"]', 2),
    ('4 Jours de Dunkerque', 'FRA', '2027-05-19', '2027-05-23', '["MAX"]', 3),
    ('Veenendaal-Veenendaal', 'NED', '2027-05-22', '2027-05-22', '[]', 1),
    ('Antwerp Port Epic', 'BEL', '2027-05-24', '2027-05-24', '["MAX"]', 2),
    ('Boucles de la Mayenne', 'FRA', '2027-05-27', '2027-05-30', '["MAX"]', 5),
    ('Tour de Wallonie', 'BEL', '2027-05-31', '2027-06-04', '[]', 2),
    ('Tour Auvergne - Rhône-Alpes', 'FRA', '2027-06-06', '2027-06-13', '["MAX"]', 6),
    ('Copenhagen Sprint', 'DEN', '2027-06-13', '2027-06-13', '["TV 2"]', 14)) v(name, land, fra, til, tv, antal)) l
  on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at;
update public.site_content set updated_at = '2027-05-15 15:10+00', data = (select jsonb_agg(p || case p ->> 'name'
    when 'Forhjulslir' then '{"title":"Opdigtet afsnit: Giroens første uge","date":"2027-05-14T04:00:00Z"}'::jsonb
    else '{"title":"Opdigtet afsnit: Hvem har benene?","date":"2027-05-12T18:00:00Z"}'::jsonb end) from jsonb_array_elements(data) p) where key = 'podcasts';

update private.runs set last_ok = '2027-05-15 19:31+00', last_error = null, error_at = null;
update private.import_queue set updated_at = '2027-05-15 19:36+00' where race_id = (select max(race_id) from private.import_queue where status = 'done');
