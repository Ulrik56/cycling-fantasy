import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, isConfigured } from './config';

// "implicit" gør, at mail-linket også virker, når mailappen åbner det i en anden browser.
export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { flowType: 'implicit' } })
  : null;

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

// Ryttere med pris og det hold, de kører for i sæsonen.
export const fetchAllRiders = async (season) => {
  const [riders, squads] = await Promise.all([
    fetchAll(() => supabase.from('riders').select('id,name,price,cyclist_id').eq('season', season)
      .order('price', { ascending: false }).order('id')),
    fetchAll(() => supabase.from('squads').select('cyclist_id,team_name,neo,nation').eq('season', season).order('cyclist_id')),
  ]);
  const byCyclist = new Map(squads.map((s) => [s.cyclist_id, s]));
  return riders.map((r) => {
    const s = byCyclist.get(r.cyclist_id);
    return { ...r, team: s?.team_name || '', neo: Boolean(s?.neo), nation: s?.nation };
  });
};

export const errorText = (e) => {
  switch (e?.code) {
    case 'over_email_send_rate_limit': return 'Der er sendt for mange mails lige nu. Vent lidt, og prøv igen.';
    case 'otp_expired': return 'Koden er forkert eller udløbet. Bed om en ny.';
    case 'email_address_not_authorized': return 'Mailudsendelse er ikke sat op endnu. Skriv til administratoren.';
    case 'email_address_invalid': return 'Mailadressen ser ikke rigtig ud.';
    default: return e?.message || 'Noget gik galt. Prøv igen.';
  }
};
