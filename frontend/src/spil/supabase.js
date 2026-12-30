import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, isConfigured } from './config';

// "implicit" gør, at mail-linket også virker, når mailappen åbner det i en anden browser.
export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { flowType: 'implicit' } })
  : null;

// Åbnet via linket i nulstillingsmailen? Læses, før Supabase rydder adressen.
export const openedAsRecovery = /[#&]type=recovery(&|$)/.test(window.location.hash);

// Kør et kald, og kast en almindelig fejl, hvis det går galt.
export const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

const PAGE = 1000; // Supabase returnerer højst 1000 rækker ad gangen
const fetchAll = async (query) => {
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const rows = await run(query().range(from, from + PAGE - 1));
    all.push(...rows);
    if (rows.length < PAGE) return all;
  }
};

// Ryttere med pris, hold og nation. registered = false: holdet er fra året før.
export const fetchAllRiders = (season) => fetchAll(() => supabase.from('riders')
  .select('id,name,price,cyclist_id,team,nation,neo,registered').eq('season', season)
  .order('price', { ascending: false }).order('id'));

// Efter deadline: alle holds ryttere
export const fetchAllPicks = () => fetchAll(() => supabase.from('team_riders')
  .select('team_id,rider_id').order('team_id').order('rider_id'));

export const fetchAllTransfers = () => fetchAll(() => supabase.from('transfers')
  .select('id,window_id,team_id,rider_id,kind,value,created_at').order('id', { ascending: false }));

export const errorText = (e) => {
  switch (e?.code) {
    case 'over_email_send_rate_limit': return 'Der er sendt for mange mails lige nu. Vent lidt, og prøv igen.';
    case 'otp_expired': return 'Koden er forkert eller udløbet. Bed om en ny.';
    case 'email_address_not_authorized': return 'Mailudsendelse er ikke sat op endnu. Skriv til administratoren.';
    case 'invalid_credentials': return 'Mail eller adgangskode er forkert.';
    case 'captcha_failed': return 'Robotfilteret sagde nej. Prøv igen, eller genindlæs siden.';
    case 'email_not_confirmed': return 'Mailen er ikke bekræftet endnu. Vælg "Glemt adgangskode" for at få en ny kode.';
    case 'user_already_exists':
    case 'email_exists': return 'Der findes allerede en bruger med den mail. Log ind, eller vælg "Glemt adgangskode".';
    case 'weak_password': return 'Adgangskoden er for svag. Vælg en længere, som er svær at gætte.';
    case 'same_password': return 'Det er den adgangskode, du allerede har. Vælg en anden.';
    case 'reauthentication_needed':
    case 'reauthentication_not_valid':
    case 'current_password_required': return 'Log ud, og vælg "Glemt adgangskode" for at skifte den.';
    case 'over_request_rate_limit': return 'Der har været for mange forsøg. Vent lidt, og prøv igen.';
    case 'signup_disabled': return 'Man kan ikke oprette sig lige nu. Skriv til administratoren.';
    case 'email_address_invalid': return 'Mailadressen ser ikke rigtig ud.';
    default: return e?.message || 'Noget gik galt. Prøv igen.';
  }
};
