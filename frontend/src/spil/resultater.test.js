import { stageLabel, groupResults, bestResults, rankText, age } from './resultater';

const row = (o) => ({ race_id: 1, race: 'Tour', class: '2.UWT', stage_race: true, stage: 'Stage 1', stage_id: 1, date: '2026-07-04', classification: 'Stage Classification', rank: 5, status: null, points: 0, own: true, ...o });

test('oversætter etaper og løbstyper', () => {
  expect(stageLabel(row({}))).toBe('1. etape');
  expect(stageLabel(row({ stage: 'Stage 3B' }))).toBe('3. b etape');
  expect(stageLabel(row({ stage: 'Final Classification', classification: 'General Classification' }))).toBe('Samlet');
  expect(stageLabel(row({ stage: 'Final Classification', classification: 'General Classification', stage_race: false }))).toBe('Linjeløb');
  expect(stageLabel(row({ stage: 'Men Under 23 - Individual Time Trial', stage_race: false }))).toBe('Enkeltstart, U23');
});

test.each([[0, 1], [1, 0]])('lægger førertrøjen sammen med etapen uanset rækkefølge', (a, b) => {
  const rows = [row({ points: 26.25, rank: 1, own: false }), row({ points: 25, rank: 1, classification: 'Stage General Classification' })];
  const [race] = groupResults([rows[a], rows[b]]);
  expect(race.rows).toHaveLength(1);
  expect(race.rows[0]).toMatchObject({ label: '1. etape', points: 51.25, jersey: 25, classification: 'Stage Classification' });
  expect(race.points).toBe(51.25);
  expect(rankText(race.rows[0])).toBe('1. (hold)');
});

test('samlet stilling først, så seneste etape', () => {
  const [race] = groupResults([
    row({ stage: 'Stage 2', stage_id: 2, date: '2026-07-05' }), row({}),
    row({ stage: 'Final Classification', stage_id: 9, classification: 'General Classification', date: '2026-07-05' })]);
  expect(race.rows.map((r) => r.label)).toEqual(['Samlet', '2. etape', '1. etape']);
});

test('status, alder og bedste resultater', () => {
  expect(rankText(row({ rank: null, status: 'DNF' }))).toBe('Udgået');
  expect(age('1996-12-30', new Date('2026-12-29T12:00:00Z'))).toBe(29);
  expect(bestResults([row({ points: 1 }), row({ points: 9 }), row({})]).map((r) => r.points)).toEqual([9, 1]);
});
