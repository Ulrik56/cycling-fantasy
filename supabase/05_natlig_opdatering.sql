-- Tider er UTC. Arbejderen kører kun, når der er noget i køen.
select cron.schedule('uci-backfill', '*/2 * * * *', $$select private.call_uci_import('{"action":"work"}') from generate_series(1,2) where exists (select 1 from private.import_queue where status='pending' or attempts<3 and status in ('error','running'))$$);
-- 477 er UCI's id for sæson 2027. Skal skiftes, når UCI's 2028-sæson starter i efteråret 2027.
select cron.schedule('uci-natlig-kalender', '30 20 * * *', $$select private.call_uci_import('{"action":"calendar","season":477}'), private.call_uci_import('{"action":"squads","year":2027}'), private.call_uci_import('{"action":"ranking","season":477,"moment":0,"newest":true}')$$);
select cron.schedule('uci-natlig-koe', '35 20 * * *', $$update private.import_queue q set status='pending', attempts=0 from public.races r where r.id=q.race_id and r.start_date<=current_date and r.end_date>=current_date-14$$);
-- Nye ryttere i trupperne får pris hver nat frem til deadline.
select cron.schedule('uci-natlig-priser', '0 21 * * *', $$select private.update_prices(2027) where now() < (select deadline from public.seasons where year=2027)$$);
