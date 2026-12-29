-- Rytterlisten viser flag, så spillerne skal kunne se nationen.
alter table public.squads add column nation text;
update public.squads q set nation = c.nation from public.cyclists c where c.id = q.cyclist_id;
-- import_squads (03) gemmer nu også c.nation i squads.
do $do$
declare d text := pg_get_functiondef('public.import_squads(integer,jsonb)'::regprocedure);
begin
  d := replace(d, '(season, cyclist_id, team_code, team_name, team_type, neo)', '(season, cyclist_id, team_code, team_name, team_type, neo, nation)');
  d := replace(d, 'x.team_type, x.neo', 'x.team_type, x.neo, c.nation');
  d := replace(d, 'neo = excluded.neo, updated_at', 'neo = excluded.neo, nation = excluded.nation, updated_at');
  execute d;
end $do$;
