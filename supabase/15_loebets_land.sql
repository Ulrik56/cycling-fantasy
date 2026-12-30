-- Land på kommende løb: alle løb, vi kender landet på, plus det, der blev fundet sidst.
create function public.race_countries() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(distinct jsonb_build_array(name, country)), '[]') from (
    select name, country from public.races where country is not null and name not ilike 'national%'
    union all
    select x ->> 'name', x ->> 'country' from public.site_content c, jsonb_array_elements(c.data) x
      where c.key = 'loeb' and x ->> 'country' is not null) k;
$$;
revoke all on function public.race_countries() from public, anon, authenticated;
grant execute on function public.race_countries() to service_role;
