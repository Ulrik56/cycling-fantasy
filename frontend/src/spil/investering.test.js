import { investering, gange } from './investering';

test('udtrykket følger point delt med pris', () => {
  const navn = (points) => investering(1000, points).trin.name;
  expect([2500, 1500, 1000, 999, 660, 330, 329, 0, -25].map(navn))
    .toEqual(['Cannibale', 'Campionissimo', 'Capitano', 'Gregario', 'Gregario', 'Brocco', 'Pacco', 'Pacco', 'Pacco']);
  expect(investering(100, -25).paid).toBe(0);
});
test('gange skrives på dansk og rundes ned', () => { expect([0.38, 0.99, 1, 0.7, 12.4].map(gange)).toEqual(['0,3×', '0,9×', '1,0×', '0,7×', '12×']); });
