-- Cycling Fantasy 2027: database, adgangsregler og funktioner.
-- Køres én gang på et tomt Supabase-projekt.

create schema if not exists private;
revoke all on schema private from public;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(display_name) between 2 and 40),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.seasons (
  year int primary key,
  budget int not null check (budget > 0),
  team_size int not null check (team_size > 0),
  deadline timestamptz not null
);

create table public.riders (
  id bigint generated always as identity primary key,
  season int not null references public.seasons (year),
  name text not null check (length(name) between 2 and 80),
  price int not null check (price >= 0),
  unique (season, name)
);

create table public.teams (
  id bigint generated always as identity primary key,
  season int not null references public.seasons (year),
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  name text not null check (length(name) between 2 and 40),
  is_complete boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (season, user_id)
);
create unique index teams_name_unique on public.teams (season, lower(name));

create table public.team_riders (
  team_id bigint not null references public.teams (id) on delete cascade,
  rider_id bigint not null references public.riders (id),
  primary key (team_id, rider_id)
);
create index team_riders_rider on public.team_riders (rider_id);

-- ---------- Hjælpefunktioner ----------
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()));
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = (select auth.uid()) and is_admin);
$$;

-- Egne ryttere altid. Andres først, når deadline er passeret.
create function private.can_see_picks(p_team bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member() and exists (
    select 1 from public.teams t join public.seasons s on s.year = t.season
    where t.id = p_team and (t.user_id = (select auth.uid()) or now() >= s.deadline));
$$;

-- ---------- Adgangsregler ----------
alter table public.profiles enable row level security;
alter table public.seasons enable row level security;
alter table public.riders enable row level security;
alter table public.teams enable row level security;
alter table public.team_riders enable row level security;

-- Kun læsning direkte. Al skrivning går gennem funktionerne nedenfor.
revoke all on public.profiles, public.seasons, public.riders, public.teams, public.team_riders
  from anon, authenticated;
grant select on public.profiles, public.seasons, public.riders, public.teams, public.team_riders
  to authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

create policy "medlemmer ser spillere" on public.profiles for select to authenticated using ((select private.is_member()));
create policy "medlemmer ser saeson" on public.seasons for select to authenticated using ((select private.is_member()));
create policy "medlemmer ser ryttere" on public.riders for select to authenticated using ((select private.is_member()));
create policy "medlemmer ser hold" on public.teams for select to authenticated using ((select private.is_member()));
create policy "ryttere skjult til deadline" on public.team_riders for select to authenticated using (private.can_see_picks(team_id));

-- ---------- Bliv medlem ----------
-- Alle, der er logget ind, kan være med. Administratorer udpeges kun direkte i databasen:
--   update public.profiles set is_admin = true
--   where user_id = (select id from auth.users where email = 'din@mail.dk');
create function public.join_game(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Du skal være logget ind.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 40 then
    raise exception 'Navnet skal være på 2-40 tegn.';
  end if;
  insert into public.profiles (user_id, display_name) values (auth.uid(), trim(p_name))
  on conflict (user_id) do nothing;
end $$;

-- ---------- Gem hold ----------
create function public.save_team(p_season int, p_name text, p_riders bigint[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.seasons; v_team bigint; v_wanted int; v_found int; v_sum bigint; v_done boolean;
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
  if v_found > s.team_size then raise exception 'Du kan højst have % ryttere.', s.team_size; end if;
  if v_sum > s.budget then raise exception 'Holdet er % point over budgettet.', v_sum - s.budget; end if;
  v_done := v_found = s.team_size;

  begin
    insert into public.teams (season, user_id, name, is_complete)
    values (p_season, auth.uid(), trim(p_name), v_done)
    on conflict (season, user_id)
      do update set name = excluded.name, is_complete = excluded.is_complete, updated_at = now()
    returning id into v_team;
  exception when unique_violation then
    raise exception 'Holdnavnet er allerede taget.';
  end;

  delete from public.team_riders where team_id = v_team;
  insert into public.team_riders (team_id, rider_id)
    select v_team, r.id from public.riders r where r.season = p_season and r.id = any (p_riders);
  return v_done;
end $$;

-- ---------- Administrator ----------
create function public.admin_set_season(p_season int, p_budget int, p_team_size int, p_deadline timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.seasons;
begin
  if not private.is_admin() then raise exception 'Kun for administratorer.'; end if;
  select * into s from public.seasons where year = p_season for update;
  if not found then raise exception 'Sæsonen findes ikke.'; end if;
  if (s.budget, s.team_size) is distinct from (p_budget, p_team_size)
     and exists (select 1 from public.teams where season = p_season) then
    raise exception 'Budget og holdstørrelse kan ikke ændres, når der er oprettet hold.';
  end if;
  -- Når holdene er blevet synlige, må ingen kunne ændre dem igen.
  if now() >= s.deadline and p_deadline > s.deadline then
    raise exception 'Deadline er passeret og kan ikke åbnes igen.';
  end if;
  update public.seasons set budget = p_budget, team_size = p_team_size, deadline = p_deadline
    where year = p_season;
end $$;

-- p_riders: [{"name": "VINGEGAARD Jonas", "price": 4160}, ...]
-- Priser på ryttere, som nogen allerede har valgt, bliver ikke ændret.
create function public.admin_import_riders(p_season int, p_riders jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_new int; v_changed int; v_locked int;
begin
  if not private.is_admin() then raise exception 'Kun for administratorer.'; end if;
  perform 1 from public.seasons where year = p_season for update;
  if not found then raise exception 'Sæsonen findes ikke.'; end if;

  with i as (select distinct on (trim(x.name)) trim(x.name) as name, x.price
             from jsonb_to_recordset(p_riders) as x (name text, price int)),
       u as (update public.riders r set price = i.price from i
             where r.season = p_season and r.name = i.name and r.price <> i.price
               and not exists (select 1 from public.team_riders tr where tr.rider_id = r.id)
             returning 1)
  select (select count(*) from u),
         (select count(*) from i join public.riders r on r.season = p_season and r.name = i.name
           where r.price <> i.price and exists (select 1 from public.team_riders tr where tr.rider_id = r.id))
    into v_changed, v_locked;

  insert into public.riders (season, name, price)
    select distinct on (trim(x.name)) p_season, trim(x.name), x.price
    from jsonb_to_recordset(p_riders) as x (name text, price int)
    on conflict (season, name) do nothing;
  get diagnostics v_new = row_count;
  return jsonb_build_object('new', v_new, 'changed', v_changed, 'locked', v_locked);
end $$;

revoke all on function public.join_game(text), public.save_team(int, text, bigint[]),
  public.admin_set_season(int, int, int, timestamptz), public.admin_import_riders(int, jsonb)
  from public, anon;
grant execute on function public.join_game(text), public.save_team(int, text, bigint[]),
  public.admin_set_season(int, int, int, timestamptz), public.admin_import_riders(int, jsonb)
  to authenticated;

-- ---------- Start på sæsonen ----------
insert into public.seasons (year, budget, team_size, deadline)
values (2027, 20000, 20, '2027-01-18 20:00 Europe/Copenhagen');
