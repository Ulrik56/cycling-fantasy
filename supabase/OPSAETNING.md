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
- Hver aften (20.30-21.00 UTC) hentes løb, trupper, strafpoint og nye priser. Efter deadline kommer nye ryttere og holdskift stadig med, men priserne er låst. Løb fra de seneste 14 dage hentes igen.
- Pris i en sæson = rytterens UCI-point året før minus strafpoint, dog mindst 100.
- Status: `select status, count(*) from private.import_queue group by 1;` Fejl står i `last_error`.
- Når UCI's 2028-sæson starter i efteråret 2027, skal sæson-id'et 477 og årstallet 2027 skiftes i de planlagte kørsler.

## Fanen Overblik

- Edge Function'en `indhold` (`11_overblik.sql`) henter kommende løb, TV og danskere fra cykelkalenderen.dk (kl. 4.40 og 15.40 UTC) og nyeste podcastafsnit fra podcastenes feeds (hver tredje time).
- Navne på danskere hentes for løb inden for 10 dage. UCI har en kalender, men ingen startlister.
- Fejler en hentning, bliver de gamle data stående. Prøv selv: `select private.call_indhold('{"action":"loeb"}');` og se svaret i `net._http_response`.
- Aflyste og udskudte løb skjules med listen `CANCELLED` i `functions/indhold/parse.ts`.
- Citaterne ligger i `frontend/src/citater.js`.

## Test og live

| | Live | Test |
|---|---|---|
| Git-gren | `main` | `test` |
| Adresse | https://cykelmanager.dk | https://cycling-fantasy-git-test-ulriks-projects-8ca3e4ee.vercel.app |
| Supabase | `cykelmanager` (jqeevfaxopfqaevqjzwz) | `cykelmanager-test` (gtoulqyxljqqicnzafyb) |

Siden vælger selv database ud fra adressen (`frontend/src/spil/config.js`). Alt andet end de rigtige adresser bruger testdatabasen.

1. Lav ændringen på grenen `test`, og push. Vercel bygger testsiden. Man skal være logget ind i Vercel for at se den.
2. Ændrer den databasen: læg den som en ny fil i `supabase/`, og kør den i testdatabasen først.
3. Når Ulrik har godkendt den: tag en ekstra backup, kør databasefilen på live, og flet `test` ind i `main`.

Testdatabasen har fem opdigtede hold og et opdigtet januar-februar 2027 (etaper med negativt id). Ingen planlagte kørsler. Frisk sportsdata: `select private.copy_table('public.races');` osv. Supabase sætter gratisprojekter på pause efter cirka en uge uden brug; de startes igen i Supabase.

## Backup

Det private arkiv `Ulrik56/cykelmanager-backup` henter hele databasen hver sjette time via Edge Function'en `backup` (`12_backup.sql`). Adgangskoder er ikke med. Gendannelse står i arkivets README og er afprøvet 30. december 2026.

## Sikkerhed

- Headere (CSP m.m.) står i `frontend/vercel.json`. Bruger siden en ny ekstern tjeneste, skal den tilføjes der.
- Robotfilter: Cloudflare Turnstile, widget "Cykelmanager". Den hemmelige nøgle står kun i Supabase under Authentication > Attack Protection.
- Adgangskoder: mindst 8 tegn, både på siden og i Supabase.

## Private ligaer (`13_ligaer.sql`)

En liga er et udsnit af den fælles stilling. Man kommer med via kode eller link (`/#liga-KODE`). Kun ligaens deltagere kan se den. Når `13_ligaer.sql` køres på live, skal `public.leagues` og `public.league_members` også med i `TABLES` i `cykelmanager-backup/backup.py`, lige efter `public.team_riders`.

## Transfervinduer (`14_transfervinduer.sql`)

- Tre vinduer på 7 dage før Giro, Tour og Vuelta. Datoerne kan ændres under Admin.
- Værdi = pris (2026-point) + point i sæsonen. Salg giver 95 %, køb koster 100 %. Højst 3 ud og 3 ind pr. vindue, og fuldt hold efter hvert skift.
- Skift er bindende, gælder straks og er synlige for alle. Holdets score er altid de nuværende rytteres point i hele sæsonen.
- Saldoen gemmes ikke. Den regnes ud af budget, hold og skift (`private.team_cash`).
- Når filen køres på live, skal `public.transfer_windows` og `public.transfers` med i `cykelmanager-backup/backup.py`, lige efter `public.team_riders`.

## Overvågning (`16_overvaagning.sql`)

- Hver hentning skriver i `private.runs`, hvornår den sidst lykkedes. `private.system_status()` samler det og tjekker også fejlede løb, manglende resultater og manglende danskernavne. Det vises øverst under Admin.
- Backup-arkivet spørger efter status, hver gang det har taget backup (hver sjette time). Er der et problem, eller fejler backuppen, opretter det en sag på GitHub, og GitHub sender en mail. Sagen lukkes af sig selv, når alt kører igen.

## Faste hold og regelside (`17_faste_hold_og_regler.sql`)

- Et hold kan kun gemmes med præcis `seasons.team_size` ryttere. Et ufærdigt hold ligger i spillerens browser (`kladde.js`) og er ikke med i spillet.
- Regelsiden (`Regler.js`) kan læses uden login via `get_rules`, som kun giver budget, holdstørrelse, deadline og transferdatoer.

## Majspillet på testsiden (`test/maj.sql`)

Testsiden leger, at det er 15. maj 2027: opdigtede resultater, 30 hold, transferskift og kommende løb. Filen må kun køres i testdatabasen og kan køres igen. Dagen står i `TEST_DAY` i `frontend/src/spil/config.js`; sæt den til `null` for at bruge dagen i dag. Den har ingen virkning på live.
