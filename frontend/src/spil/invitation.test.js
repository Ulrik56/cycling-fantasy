import { codeFromHash, showCode, takeInvite, savedInvite, saveInvite } from './invitation';

test('læser koden fra et invitationslink og ikke andet', () => {
  expect(codeFromHash('#liga-ABCDEFGH')).toBe('ABCDEFGH');
  expect(codeFromHash('#liga-abcd-efgh')).toBe('ABCDEFGH');
  ['#rytter-12', '#access_token=x&type=signup', '', '#liga-'].forEach((h) => expect(codeFromHash(h)).toBe(null));
  expect(showCode('ABCDEFGH')).toBe('ABCD-EFGH');
});

test('husker invitationen, til den er brugt', () => {
  window.location.hash = '#liga-ABCDEFGH';
  expect(takeInvite()).toBe('ABCDEFGH');
  expect(window.location.hash).toBe('');
  expect(takeInvite()).toBe('ABCDEFGH');
  saveInvite(null);
  expect(savedInvite()).toBe(null);
});
