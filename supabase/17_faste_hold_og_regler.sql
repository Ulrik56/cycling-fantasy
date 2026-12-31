-- Et hold kan kun gemmes med præcis det antal ryttere, sæsonen kræver. Kladder ligger i spillerens egen browser.
create or replace function public.save_team(p_season int, p_name text, p_riders bigint[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.seasons; v_team bigint; v_wanted int; v_found int; v_sum bigint;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  select * into s from public.seasons where year = p_season for share;
  if not found then raise exception 'Sæsonen findes ikke.'; end if;
  if now() >= s.deadline then raise exception 'Deadline er passeret. Holdene er låst.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 40 then
    raise exception 'Holdnavnet skal være på 2-40 tegn.';
  end if;

  select count(distinct x) into v_wanted from unnest(coalesce(p_riders, '{}')) x;
  perform 1 from public.riders where season = p_season and id = any (p_riders) order by id for share;
  select count(*), coalesce(sum(price), 0) into v_found, v_sum
    from public.riders where season = p_season and id = any (p_riders);
  if v_found <> v_wanted then raise exception 'En af rytterne findes ikke i denne sæson.'; end if;
  if v_found <> s.team_size then raise exception 'Holdet skal have præcis % ryttere. Du har valgt %.', s.team_size, v_found; end if;
  if v_sum > s.budget then raise exception 'Holdet er % point over budgettet.', v_sum - s.budget; end if;

  begin
    insert into public.teams (season, user_id, name, is_complete)
    values (p_season, auth.uid(), trim(p_name), true)
    on conflict (season, user_id)
      do update set name = excluded.name, is_complete = excluded.is_complete, updated_at = now()
    returning id into v_team;
  exception when unique_violation then
    raise exception 'Holdnavnet er allerede taget.';
  end;

  delete from public.team_riders where team_id = v_team;
  insert into public.team_riders (team_id, rider_id)
    select v_team, r.id from public.riders r where r.season = p_season and r.id = any (p_riders);
  return true;
end $$;

-- Reglerne kan læses, før man opretter sig. Her er kun de tal, regelsiden viser.
create function public.get_rules(p_season int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'season', jsonb_build_object('year', s.year, 'budget', s.budget, 'team_size', s.team_size, 'deadline', s.deadline),
    'windows', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'opens_at', w.opens_at, 'closes_at', w.closes_at) order by w.opens_at)
                from public.transfer_windows w where w.season = s.year), '[]'))
  from public.seasons s where s.year = p_season;
$$;
revoke all on function public.get_rules(int) from public;
grant execute on function public.get_rules(int) to anon, authenticated;
