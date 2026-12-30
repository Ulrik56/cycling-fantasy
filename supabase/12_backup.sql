-- Backup: alle tabeller kan hentes side for side af Edge Function'en `backup` og lægges ind igen med private.restore_table.

create or replace function private.backup_order(p_table text) returns text
language sql immutable set search_path = '' as $$
  -- Rækkefølgen er også den, tabellerne skal lægges ind i.
  select case p_table
    when 'auth.users' then 'id' when 'public.profiles' then 'user_id' when 'public.seasons' then 'year'
    when 'public.cyclists' then 'id' when 'public.riders' then 'id' when 'public.teams' then 'id'
    when 'public.team_riders' then 'team_id, rider_id' when 'public.reports' then 'id'
    when 'public.squads' then 'season, cyclist_id' when 'public.races' then 'id' when 'public.stages' then 'id'
    when 'public.results' then 'stage_id, id' when 'public.site_content' then 'key'
    when 'private.retired' then 'name, birth_date' when 'private.penalties' then 'moment_id, cyclist_id'
    when 'private.points_before' then 'season, cyclist_id' when 'private.uci_ranking' then 'moment_id, uci_id'
    when 'private.import_queue' then 'race_id' end;
$$;

create or replace function public.backup_page(p_table text, p_offset int, p_limit int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_order text := private.backup_order(p_table); v_cols text := 't.*';
begin
  if v_order is null then raise exception 'Ukendt tabel: %', p_table; end if;
  -- Adgangskoder (også krypterede) kommer aldrig med i backuppen.
  if p_table = 'auth.users' then v_cols := 't.id, t.email, t.email_confirmed_at, t.created_at'; end if;
  execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''name_key''), ''[]'') from (select %s from %s t order by %s offset %s limit %s) x',
    v_cols, p_table, v_order, greatest(p_offset, 0), least(greatest(p_limit, 1), 10000)) into v;
  return v;
end $$;

-- Lægger rækker ind igen. Rækker, der findes i forvejen, røres ikke.
create or replace function private.restore_table(p_table text, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare v_cols text; n int;
begin
  if private.backup_order(p_table) is null then raise exception 'Ukendt tabel: %', p_table; end if;
  if jsonb_array_length(p_rows) = 0 then return 0; end if;
  select string_agg(quote_ident(k), ', ') into v_cols from jsonb_object_keys(p_rows -> 0) k;
  execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s, $1) on conflict do nothing',
    p_table, v_cols, v_cols, p_table) using p_rows;
  get diagnostics n = row_count;
  if p_table in ('public.cyclists', 'public.riders', 'public.teams', 'public.reports', 'public.results') then
    execute format('select setval(pg_get_serial_sequence(%L, ''id''), (select max(id) from %s))', p_table, p_table);
  end if;
  return n;
end $$;

revoke all on function public.backup_page(text, int, int) from public, anon, authenticated;
revoke all on function private.restore_table(text, jsonb), private.backup_order(text) from public, anon, authenticated;
grant execute on function public.backup_page(text, int, int) to service_role;
