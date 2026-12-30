import { withValues, handel, saleOf, grouped } from './handel';

const riders = [{ id: 1, name: 'A', price: 1000 }, { id: 2, name: 'B', price: 100 }, { id: 3, name: 'C', price: 100 }];
const [a, b, c] = withValues(riders, [{ id: 1, points: 500.5 }, { id: 2, points: 900 }, { id: 3, points: -500 }]);
const status = { cash: 50 };

test('værdi er pris plus point og aldrig under nul', () => {
  expect([a.value, b.value, c.value]).toEqual([1500.5, 1000, 0]);
  expect(saleOf(a.value)).toBe(1425.48);
});

test('regner saldo og 5 % i gebyr, og siger hvad der mangler', () => {
  const go = (out, bought, now = 20) => handel({ status, teamSize: 20, now, out, bought });
  expect(go([a], [b])).toEqual({ income: 1425.48, fee: 75.02, cost: 1000, left: 475.48, size: 20, problem: '' });
  expect(go([a], []).problem).toBe('Køb 1 rytter mere.');
  expect(go([], [b, c]).problem).toBe('Sælg 2 ryttere mere.');
  expect(go([b], [a]).problem).toBe('Du har ikke point nok.');
  expect(go([], []).problem).toMatch('Vælg');
});

test('samler et skift, også når flere ryttere er med', () => {
  const t = (kind, id, at) => ({ team_id: 1, kind, rider_id: id, created_at: at });
  const g = grouped([t('ud', 1, '2027-05-01'), t('ind', 2, '2027-05-01'), t('ud', 3, '2027-05-02'), t('ind', 4, '2027-05-02')]);
  expect(g.map((x) => [x.ud.length, x.ind.length, x.at])).toEqual([[1, 1, '2027-05-02'], [1, 1, '2027-05-01']]);
});
