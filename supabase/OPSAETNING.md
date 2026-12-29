# Opsætning af login og database

- Side: https://cykelmanager.dk (Vercel-projektet "cycling-fantasy", DNS hos Simply.com)
- Database og login: Supabase-projektet "cykelmanager" (Stockholm, gratisplan). `01_database.sql` er kørt.
- Login-mails: sendes fra login@cykelmanager.dk via Resend, som er koblet til Supabase.
- Mailtekster, Site URL og Redirect URLs er sat i Supabase under Authentication.

En administrator udpeges med SQL'en ved "Bliv medlem" i `01_database.sql`, når personen har logget ind første gang.
Ryttere og priser lægges ind under fanen Admin i spillet.
Daglige 2027-point og stilling er ikke koblet på databasen endnu.
