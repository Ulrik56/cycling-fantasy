-- Indhold til fanen Overblik: kommende løb med danskere og nyeste podcastafsnit.
create table public.site_content (
  key text primary key check (key in ('loeb', 'podcasts')),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
revoke all on public.site_content from anon, authenticated;
grant select on public.site_content to authenticated;
create policy "medlemmer ser indhold" on public.site_content for select to authenticated using ((select private.is_member()));

create function public.import_content(p_key text, p_data jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.site_content (key, data) values (p_key, p_data)
  on conflict (key) do update set data = excluded.data, updated_at = now();
$$;
create function public.danish_cyclists() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name)), '[]') from public.cyclists where nation = 'DEN' and uci_id is not null;
$$;
revoke all on function public.import_content(text, jsonb), public.danish_cyclists() from public, anon, authenticated;
grant execute on function public.import_content(text, jsonb), public.danish_cyclists() to service_role;

create function private.call_indhold(p_body jsonb) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://jqeevfaxopfqaevqjzwz.supabase.co/functions/v1/indhold',
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-import-key',
      (select decrypted_secret from vault.decrypted_secrets where name = 'uci_import_key')),
    timeout_milliseconds := 120000);
$$;
revoke all on function private.call_indhold(jsonb) from public, anon, authenticated;

-- Løb morgen og eftermiddag, podcasts hver tredje time (UTC).
select cron.schedule('indhold-loeb', '40 4,15 * * *', $$select private.call_indhold('{"action":"loeb"}')$$);
select cron.schedule('indhold-podcasts', '10 */3 * * *', $$select private.call_indhold('{"action":"podcasts"}')$$);
