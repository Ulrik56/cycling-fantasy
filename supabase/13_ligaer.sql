-- Private ligaer. Alle er stadig med i den fælles stilling. En liga er et udsnit af den for dem, der har koden.
create table public.leagues (
  id bigint generated always as identity primary key,
  season int not null references public.seasons (year),
  name text not null check (length(name) between 2 and 40),
  code text not null unique,
  owner uuid references public.profiles (user_id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.league_members (
  league_id bigint not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index league_members_user on public.league_members (user_id);
create index leagues_owner on public.leagues (owner);
create index leagues_season on public.leagues (season);

create function private.in_league(p_league bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_members where league_id = p_league and user_id = (select auth.uid()));
$$;

-- 8 tegn uden dem, der ligner hinanden (I, L, O, 0 og 1).
create function private.new_league_code() returns text
language plpgsql security definer set search_path = '' as $$
declare a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea; v text;
begin
  loop
    b := extensions.gen_random_bytes(8);
    select string_agg(substr(a, get_byte(b, i) % length(a) + 1, 1), '') into v from generate_series(0, 7) i;
    exit when not exists (select 1 from public.leagues where code = v);
  end loop;
  return v;
end $$;
create function private.clean_code(p_code text) returns text
language sql immutable set search_path = '' as $$ select upper(regexp_replace(coalesce(p_code, ''), '[^a-zA-Z0-9]', '', 'g')); $$;

alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
revoke all on public.leagues, public.league_members from anon, authenticated;
grant select on public.leagues, public.league_members to authenticated;
create policy "deltagere ser ligaen" on public.leagues for select to authenticated using (private.in_league(id));
create policy "deltagere ser hinanden" on public.league_members for select to authenticated using (private.in_league(league_id));

create function public.create_league(p_season int, p_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 40 then raise exception 'Ligaens navn skal være på 2-40 tegn.'; end if;
  -- Låser spillerens egen række, så grænsen også holder ved mange samtidige kald.
  perform 1 from public.profiles where user_id = auth.uid() for update;
  if (select count(*) from public.leagues where owner = auth.uid() and season = p_season) >= 10 then
    raise exception 'Du kan højst oprette 10 ligaer.';
  end if;
  insert into public.leagues (season, name, code, owner)
    values (p_season, trim(p_name), private.new_league_code(), auth.uid()) returning id into v_id;
  insert into public.league_members (league_id, user_id) values (v_id, auth.uid());
  return v_id;
end $$;

-- Hvad er det for en liga, jeg er inviteret til?
create function public.league_by_code(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  select jsonb_build_object('id', l.id, 'name', l.name, 'owner', p.display_name, 'member', private.in_league(l.id),
      'members', (select count(*) from public.league_members m where m.league_id = l.id))
    into v from public.leagues l left join public.profiles p on p.user_id = l.owner where l.code = private.clean_code(p_code);
  if v is null then raise exception 'Der er ingen liga med den kode. Tjek koden, eller bed om en ny.'; end if;
  return v;
end $$;

create function public.join_league(p_code text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  select id into v_id from public.leagues where code = private.clean_code(p_code) for share;
  if v_id is null then raise exception 'Der er ingen liga med den kode. Tjek koden, eller bed om en ny.'; end if;
  insert into public.league_members (league_id, user_id) values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

create function public.leave_league(p_league bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.leagues where id = p_league and owner = auth.uid()) then
    raise exception 'Du har oprettet ligaen. Du kan slette den, men ikke forlade den.';
  end if;
  delete from public.league_members where league_id = p_league and user_id = auth.uid();
end $$;

create function public.delete_league(p_league bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.leagues where id = p_league and owner = auth.uid();
  if not found then raise exception 'Kun den, der har oprettet ligaen, kan slette den.'; end if;
end $$;

-- Koden skiftes samtidig, ellers kunne spilleren bare melde sig ind igen.
create function public.remove_from_league(p_league bigint, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user = auth.uid() then raise exception 'Du kan ikke fjerne dig selv.'; end if;
  update public.leagues set code = private.new_league_code() where id = p_league and owner = auth.uid();
  if not found then raise exception 'Kun den, der har oprettet ligaen, kan fjerne spillere.'; end if;
  delete from public.league_members where league_id = p_league and user_id = p_user;
end $$;

revoke all on function private.in_league(bigint), private.new_league_code(), private.clean_code(text) from public, anon, authenticated;
grant execute on function private.in_league(bigint) to authenticated;
revoke all on function public.create_league(int, text), public.league_by_code(text), public.join_league(text),
  public.leave_league(bigint), public.delete_league(bigint), public.remove_from_league(bigint, uuid) from public, anon;
grant execute on function public.create_league(int, text), public.league_by_code(text), public.join_league(text),
  public.leave_league(bigint), public.delete_league(bigint), public.remove_from_league(bigint, uuid) to authenticated;

-- Med i backuppen
create or replace function private.backup_order(p_table text) returns text
language sql immutable set search_path = '' as $$
  -- Rækkefølgen er også den, tabellerne skal lægges ind i.
  select case p_table
    when 'auth.users' then 'id' when 'public.profiles' then 'user_id' when 'public.seasons' then 'year'
    when 'public.cyclists' then 'id' when 'public.riders' then 'id' when 'public.teams' then 'id'
    when 'public.team_riders' then 'team_id, rider_id' when 'public.leagues' then 'id'
    when 'public.league_members' then 'league_id, user_id' when 'public.reports' then 'id'
    when 'public.squads' then 'season, cyclist_id' when 'public.races' then 'id' when 'public.stages' then 'id'
    when 'public.results' then 'stage_id, id' when 'public.site_content' then 'key'
    when 'private.retired' then 'name, birth_date' when 'private.penalties' then 'moment_id, cyclist_id'
    when 'private.points_before' then 'season, cyclist_id' when 'private.uci_ranking' then 'moment_id, uci_id'
    when 'private.import_queue' then 'race_id' end;
$$;
do $$ declare d text; a text := '''public.teams'', ''public.reports''';
begin
  select pg_get_functiondef('private.restore_table(text,jsonb)'::regprocedure) into d;
  if position(a in d) = 0 then raise exception 'restore_table ser anderledes ud'; end if;
  execute replace(d, a, '''public.teams'', ''public.leagues'', ''public.reports''');
end $$;
