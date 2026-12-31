// Udtrykkene fra 2026-udgaven. from = point i 2027 delt med prisen, så 1 betyder, at prisen er kørt hjem.
export const TRIN = [
  { from: 2.5, id: 'cannibale', name: 'Cannibale', emoji: '🦈', text: 'Kannibalen, som Eddy Merckx. Mindst 2,5 gange prisen.' },
  { from: 1.5, id: 'campionissimo', name: 'Campionissimo', emoji: '🤑', text: 'Mesteren over dem alle. Mindst 1,5 gange prisen.' },
  { from: 1, id: 'capitano', name: 'Capitano', emoji: '💰', text: 'Kaptajnen. Hele prisen er kørt hjem.' },
  { from: 0.66, id: 'gregario', name: 'Gregario', emoji: '⏳', text: 'Hjælperytteren. Mindst to tredjedele af prisen.' },
  { from: 0.33, id: 'brocco', name: 'Brocco', emoji: '😬', text: 'Krikken. Mindst en tredjedel af prisen.' },
  { from: -Infinity, id: 'pacco', name: 'Pacco', emoji: '🥶', text: 'Fiaskokøbet. Under en tredjedel af prisen.' },
];

export function investering(price, points) {
  const paid = Math.max(0, points) / price;
  return { paid, trin: TRIN.find((t) => paid >= t.from) };
}
// Rundes ned, så 0,99 ikke ligner en hel pris.
export const gange = (paid) => `${(paid >= 10 ? Math.floor(paid) : Math.floor(paid * 10 + 1e-9) / 10).toLocaleString('da-DK', { minimumFractionDigits: paid >= 10 ? 0 : 1 })}×`;
