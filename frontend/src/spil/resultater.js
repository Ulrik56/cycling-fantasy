// Gør UCI's resultater klar til visning.

const parse = (iso) => new Date(`${iso}T12:00:00Z`);
const fmt = (iso, options) => parse(iso).toLocaleDateString('da-DK', { timeZone: 'UTC', ...options });
export const dateText = (iso) => fmt(iso, { day: 'numeric', month: 'short' });
export const periodText = (from, to) => (from === to ? dateText(from) : `${dateText(from)} – ${dateText(to)}`);

export const age = (iso, today = new Date()) => {
  const b = parse(iso);
  const had = today.getUTCMonth() > b.getUTCMonth() || (today.getUTCMonth() === b.getUTCMonth() && today.getUTCDate() >= b.getUTCDate());
  return today.getUTCFullYear() - b.getUTCFullYear() - (had ? 0 : 1);
};

export const stageLabel = (r) => {
  if (r.classification === 'Points Classification') return 'Pointtrøjen';
  if (r.classification === 'Mountain Classification') return 'Bjergtrøjen';
  if (r.classification === 'Stage General Classification') return 'Førertrøjen';
  const stage = /^Stage (\w+)$/.exec(r.stage);
  if (stage) return `${stage[1].replace(/^(\d+)([A-Z]?)$/, (_, n, part) => `${n}.${part ? ` ${part.toLowerCase()}` : ''}`)} etape`;
  if (/^prologue$/i.test(r.stage)) return 'Prolog';
  if (r.stage_race) return 'Samlet';
  const kind = /mixed/i.test(r.stage) ? 'Mixed-stafet' : /team time trial/i.test(r.stage) ? 'Holdtidskørsel'
    : /time trial/i.test(r.stage) ? 'Enkeltstart' : 'Linjeløb';
  return /under 23/i.test(r.stage) ? `${kind}, U23` : kind;
};

const STATUS = { DNF: 'Udgået', ABD: 'Udgået', DNS: 'Ikke startet', OTL: 'Uden for tid', DSQ: 'Diskvalificeret', LAP: 'Overhalet', OVL: 'Overhalet', REL: 'Rykket ned' };
export const rankText = (r) => {
  if (r.rank) {
    const team = !r.own && ['Stage Classification', 'General Classification'].includes(r.classification);
    return `${r.rank}.${team ? ' (hold)' : ''}`;
  }
  return r.status ? STATUS[r.status] || r.status : '–';
};

export const bestResults = (results, n = 5) => results.filter((r) => r.points > 0)
  .sort((a, b) => b.points - a.points || (a.date < b.date ? 1 : -1)).slice(0, n);

// Ét punkt pr. løb, nyeste først. Point for førertrøjen lægges sammen med etapen.
export const groupResults = (results) => {
  const races = new Map();
  results.forEach((r) => {
    if (!races.has(r.race_id)) races.set(r.race_id, { id: r.race_id, name: r.race, class: r.class, from: r.date, to: r.date, points: 0, rows: [] });
    const race = races.get(r.race_id);
    if (r.date < race.from) race.from = r.date;
    if (r.date > race.to) race.to = r.date;
    race.points += r.points;
    const jersey = r.classification === 'Stage General Classification';
    const same = jersey || r.classification === 'Stage Classification'
      ? race.rows.find((x) => x.stage_id === r.stage_id) : null;
    if (same) {
      const main = jersey ? same : { ...same, ...r };
      Object.assign(same, main, { label: stageLabel(jersey ? same : r), points: same.points + r.points, jersey: jersey ? r.points : same.jersey });
    } else {
      race.rows.push({ ...r, key: `${r.stage_id}-${r.classification}`, label: stageLabel(r), jersey: jersey ? r.points : 0 });
    }
  });
  const list = [...races.values()].sort((a, b) => (a.to < b.to ? 1 : a.to > b.to ? -1 : 0));
  const weight = (x) => (/^Stage |^prologue/i.test(x.stage) ? 1 : 0); // samlet stilling øverst
  list.forEach((race) => race.rows.sort((a, b) => weight(a) - weight(b)
    || (a.date < b.date ? 1 : a.date > b.date ? -1 : b.stage.localeCompare(a.stage, 'da', { numeric: true }) || b.points - a.points)));
  return list;
};
