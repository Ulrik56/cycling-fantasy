// Lægger rytternes point sammen til en stilling. Lige mange point giver samme placering.
export function standings({ teams, picks, riders, points }) {
  const byRider = new Map(riders.map((r) => [r.id, r]));
  const score = new Map(points.map((p) => [p.id, p]));
  const none = { points: 0, gain: 0, penalty: 0 };
  const lists = new Map(teams.map((t) => [t.id, []]));
  picks.forEach((p) => {
    const rider = byRider.get(p.rider_id);
    if (rider) lists.get(p.team_id)?.push({ rider, ...(score.get(p.rider_id) || none) });
  });
  const sum = (list, key) => Math.round(list.reduce((n, x) => n + Number(x[key]), 0) * 100) / 100;
  const rows = teams.map((team) => {
    const list = lists.get(team.id).sort((a, b) => b.points - a.points || b.rider.price - a.rider.price);
    return { team, list, points: sum(list, 'points'), gain: sum(list, 'gain') };
  }).filter((r) => r.list.length)
    .sort((a, b) => b.points - a.points || a.team.name.localeCompare(b.team.name, 'da'));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].points === r.points ? rows[i - 1].rank : i + 1; });
  return rows;
}
