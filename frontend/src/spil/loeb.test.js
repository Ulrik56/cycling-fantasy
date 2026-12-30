import { visteLoeb } from './loeb';

const race = (name, count, ...days) => ({ name, count, from: days[0], to: days[days.length - 1], days: days.map((day) => ({ day, stage: null, tv: [] })) });

test('skjuler løb, der er slut, og viser mindst fem kommende', () => {
  const races = [race('slut', 0, '2027-01-01'), race('i gang', 0, '2027-01-04', '2027-01-06'),
    ...['10', '20', '21', '22', '23', '24'].map((d) => race(d, 0, `2027-01-${d}`))];
  const { shown, more } = visteLoeb(races, '2027-01-05', false);
  expect(shown.map((r) => r.name)).toEqual(['i gang', '10', '20', '21', '22']);
  expect(more).toBe(2);
  expect(visteLoeb(races, '2027-01-05', true).shown).toHaveLength(7);
});

test('viser hele ugen, også når der er mange løb, med flest danskere først', () => {
  const races = Array.from({ length: 8 }, (_, i) => race(`${i}`, i, '2027-02-02'));
  expect(visteLoeb(races, '2027-02-01', false).shown.map((r) => r.count)).toEqual([7, 6, 5, 4, 3, 2, 1, 0]);
});
