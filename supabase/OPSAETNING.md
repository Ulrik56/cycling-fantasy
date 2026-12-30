# Opsætning af login og database

- Side: https://cykelmanager.dk (Vercel-projektet "cycling-fantasy", DNS hos Simply.com)
- Database og login: Supabase-projektet "cykelmanager" (Stockholm, gratisplan). `01_database.sql` er kørt.
- Login-mails: sendes fra login@cykelmanager.dk via Resend, som er koblet til Supabase.
- Login er mail og adgangskode. Der sendes kun mail, når man opretter sig (Confirm sign up) eller har glemt adgangskoden (Reset password). Begge mailtekster skal indeholde koden `{{ .Token }}`.
- Mailtekster, Site URL og Redirect URLs er sat i Supabase under Authentication.

En administrator udpeges med SQL'en ved "Bliv medlem" i `01_database.sql`, når personen har logget ind første gang.
Ryttere og priser hentes automatisk (se nedenfor).
Stillingen (`10_stilling.sql`) tæller UCI-point fra 1. januar minus strafpoint. "Siden i går" måles mod rytternes point kl. 20.25 UTC, lige før aftenens opdatering.

## Ryttere, resultater og priser

- Data kommer fra UCI (DataRide og Teams & Riders) via Edge Function'en `uci-import`. SQL-filerne 02-06 er kørt.
- Hver aften (20.30-21.00 UTC) hentes løb, trupper, strafpoint og nye priser. Løb fra de seneste 14 dage hentes igen.
- Pris i en sæson = rytterens UCI-point året før minus strafpoint, dog mindst 100.
- Status: `select status, count(*) from private.import_queue group by 1;` Fejl står i `last_error`.
- Når UCI's 2028-sæson starter i efteråret 2027, skal sæson-id'et 477 og årstallet 2027 skiftes i de planlagte kørsler.

## Fanen Overblik

- Edge Function'en `indhold` (`11_overblik.sql`) henter kommende løb, TV og danskere fra cykelkalenderen.dk (kl. 4.40 og 15.40 UTC) og nyeste podcastafsnit fra podcastenes feeds (hver tredje time).
- Navne på danskere hentes for løb inden for 10 dage. UCI har en kalender, men ingen startlister.
- Fejler en hentning, bliver de gamle data stående. Prøv selv: `select private.call_indhold('{"action":"loeb"}');` og se svaret i `net._http_response`.
- Citaterne ligger i `frontend/src/citater.js`.
