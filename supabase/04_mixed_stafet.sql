-- Mixed-stafetter giver også point til herrerne. Beholder kun ryttere, der har stået på herrernes rangliste eller i en trup.
create function public.import_known(p_rows jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x ->> 'sort')::int), '[]'::jsonb)
  from jsonb_array_elements(p_rows) x
  where exists (select 1 from public.cyclists c where c.uci_id is not null
    and c.name_key = upper(x ->> 'name') and c.birth_date = (x ->> 'birth_date')::date);
$$;
revoke all on function public.import_known(jsonb) from public, anon, authenticated;
grant execute on function public.import_known(jsonb) to service_role;
