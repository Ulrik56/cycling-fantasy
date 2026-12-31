// To Supabase-projekter: det rigtige og et til test. Kun de rigtige adresser får de rigtige data,
// så en testside aldrig kan komme til at ændre spillernes hold.
// Nøglerne må gerne ligge offentligt: adgangsreglerne i databasen beskytter data.
// Brug ALDRIG "secret"- eller "service_role"-nøglen her.
const LIVE_HOSTS = ['cykelmanager.dk', 'www.cykelmanager.dk', 'cycling-fantasy.vercel.app'];
export const isLive = (host) => LIVE_HOSTS.includes(host);
export const IS_TEST = !isLive(window.location.hostname);

const live = {
  url: 'https://jqeevfaxopfqaevqjzwz.supabase.co',
  key: 'sb_publishable_ouifpd9hJda-zu-9E17uwQ__RoylE8H',
  turnstile: '0x4AAAAAAHJmU2suiqgg1PY-', // Cloudflares robotfilter
};
const test = {
  url: 'https://gtoulqyxljqqicnzafyb.supabase.co',
  key: 'sb_publishable_FIzyNW_RFULD92LHMSLAug_ASKD-wmq',
  turnstile: null,
};
export const { url: SUPABASE_URL, key: SUPABASE_PUBLISHABLE_KEY, turnstile: TURNSTILE_SITEKEY } = IS_TEST ? test : live;

// Testsiden leger, at det er en anden dag (supabase/test/maj.sql har lagt data ind til den). null = dagen i dag.
export const TEST_DAY = IS_TEST ? '2027-05-15T18:00:00+02:00' : null;
export const nu = () => (TEST_DAY ? new Date(TEST_DAY) : new Date());

export const SEASON = 2027;
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
