import { standings } from './sammentaelling';

const riders = [1, 2, 3].map((id) => ({ id, name: `R${id}`, price: id * 100 }));
const team = (id, name) => ({ id, name });

test('lægger point sammen, deler placering og springer tomme hold over', () => {
  const rows = standings({
    riders,
    teams: [team(1, 'B'), team(2, 'A'), team(3, 'C'), team(4, 'Tom')],
    picks: [[1, 1], [1, 2], [2, 1], [2, 2], [3, 3]].map(([team_id, rider_id]) => ({ team_id, rider_id })),
    points: [{ id: 1, points: 10.1, gain: 0.1, penalty: 0 }, { id: 2, points: 20.2, gain: 0.2, penalty: 0 }, { id: 3, points: -5, gain: -5, penalty: 5 }],
  });
  expect(rows.map((r) => [r.rank, r.team.name, r.points, r.gain])).toEqual([[1, 'A', 30.3, 0.3], [1, 'B', 30.3, 0.3], [3, 'C', -5, -5]]);
  expect(rows[0].list.map((x) => x.rider.id)).toEqual([2, 1]);
});

test('ryttere uden resultater tæller nul', () => {
  const [row] = standings({ riders, teams: [team(1, 'A')], picks: [{ team_id: 1, rider_id: 3 }], points: [] });
  expect(row.points).toBe(0);
});
