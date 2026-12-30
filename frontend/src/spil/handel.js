// Samme regnestykke som make_transfer i databasen. Databasen har altid det sidste ord.
export const MAX = 3;
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const saleOf = (value) => r2(value * 0.95);

export function withValues(riders, points) {
  const score = new Map(points.map((p) => [p.id, Number(p.points)]));
  return riders.map((r) => {
    const pts = score.get(r.id) || 0;
    return { ...r, pts, value: r2(Math.max(0, r.price + pts)) };
  }).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'da'));
}

export function handel({ status, teamSize, now, out, bought }) {
  const income = r2(out.reduce((n, r) => n + saleOf(r.value), 0));
  const fee = r2(out.reduce((n, r) => n + r.value, 0) - income);
  const cost = r2(bought.reduce((n, r) => n + r.value, 0));
  const left = r2(Number(status.cash) + income - cost);
  const size = now - out.length + bought.length;
  const missing = teamSize - size;
  const people = (n) => (n === 1 ? '1 rytter' : `${n} ryttere`);
  let problem = '';
  if (!out.length && !bought.length) problem = 'Vælg, hvem du vil sælge og købe.';
  else if (missing > 0) problem = `Køb ${people(missing)} mere.`;
  else if (missing < 0) problem = `Sælg ${people(-missing)} mere.`;
  else if (left < 0) problem = 'Du har ikke point nok.';
  return { income, fee, cost, left, size, problem };
}

// Alle ryttere fra det samme skift har samme tidspunkt.
export function grouped(transfers) {
  const groups = new Map();
  transfers.forEach((t) => {
    const key = `${t.team_id} ${t.created_at}`;
    if (!groups.has(key)) groups.set(key, { key, team_id: t.team_id, at: t.created_at, ud: [], ind: [] });
    groups.get(key)[t.kind].push(t);
  });
  return [...groups.values()].sort((a, b) => b.at.localeCompare(a.at));
}
