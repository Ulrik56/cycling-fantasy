-- Spillere kan melde fejl. Kun administratoren kan læse dem.
create table public.reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  kind text not null check (kind in ('mangler', 'point', 'rytter', 'andet')),
  rider text check (length(rider) <= 80),
  message text not null check (length(message) between 5 and 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index reports_user on public.reports (user_id, created_at);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
grant select on public.reports to authenticated;
create policy "admin ser fejlmeldinger" on public.reports for select to authenticated using ((select private.is_admin()));

create function public.submit_report(p_kind text, p_rider text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'Du er ikke med i spillet endnu.'; end if;
  if length(trim(coalesce(p_message, ''))) not between 5 and 1000 then
    raise exception 'Beskriv fejlen med 5-1000 tegn.';
  end if;
  if (select count(*) from public.reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Du har sendt mange fejlmeldinger i dag. Prøv igen i morgen.';
  end if;
  insert into public.reports (user_id, kind, rider, message)
    values (auth.uid(), p_kind, nullif(left(trim(coalesce(p_rider, '')), 80), ''), trim(p_message));
end $$;

create function public.admin_resolve_report(p_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Kun for administratorer.'; end if;
  update public.reports set resolved_at = case when p_done then now() end where id = p_id;
end $$;
revoke all on function public.submit_report(text, text, text), public.admin_resolve_report(bigint, boolean) from public, anon;
grant execute on function public.submit_report(text, text, text), public.admin_resolve_report(bigint, boolean) to authenticated;

-- NeoPro = første år. UCI's neo-mærke gælder også andet år, så dem, der også var neo året før, tæller ikke med.
do $do$
declare d text := pg_get_viewdef('private.rider_prices'::regclass); o text := d;
begin
  d := replace(d, 'COALESCE(now_q.neo, false) AS neo', '(COALESCE(now_q.neo, false) AND NOT COALESCE(old_q.neo, false)) AS neo');
  if d = o then raise exception 'fandt ikke neo'; end if;
  execute 'create or replace view private.rider_prices as ' || d;
end $do$;

-- Samme rytter med to UCI-ID'er (se SAME i uci-import): HONORÉ 17087 -> 371, FLOREZ GARCES 17372 -> 1389.
update public.squads set cyclist_id = 371 where cyclist_id = 17087;
update public.squads set cyclist_id = 1389 where cyclist_id = 17372;
update public.cyclists set uci_id = null, name = 'DUBLET ' || name, needs_review = true where id in (17087, 17372);
