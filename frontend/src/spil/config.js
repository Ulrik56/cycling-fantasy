// Supabase-projektet "cykelmanager".
// Begge værdier må gerne ligge offentligt: adgangsreglerne i databasen beskytter data.
// Brug ALDRIG "secret"- eller "service_role"-nøglen her.
export const SUPABASE_URL = 'https://jqeevfaxopfqaevqjzwz.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ouifpd9hJda-zu-9E17uwQ__RoylE8H';

export const SEASON = 2027;
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
