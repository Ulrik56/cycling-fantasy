import { isLive, IS_TEST } from './config';

test('kun de rigtige adresser bruger den rigtige database', () => {
  expect(isLive('cykelmanager.dk')).toBe(true);
  expect(isLive('www.cykelmanager.dk')).toBe(true);
  ['localhost', 'cycling-fantasy-git-test-ulrik56.vercel.app', 'cykelmanager.dk.example.com', ''].forEach((h) => expect(isLive(h)).toBe(false));
  expect(IS_TEST).toBe(true);
});
