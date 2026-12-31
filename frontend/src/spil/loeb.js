import { nu } from './config';

export const idag = (now = nu()) => now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });

// Løb i gang eller inden for en uge. Er der færre end fem, vises de næste også.
export function visteLoeb(races, today, all) {
  const week = new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10);
  const next = (r) => r.days.find((d) => d.day >= today)?.day;
  const coming = races.filter((r) => r.to >= today && next(r)).sort((a, b) => next(a).localeCompare(next(b)) || b.count - a.count);
  const soon = coming.filter((r) => next(r) <= week).length;
  const shown = all ? coming : coming.slice(0, Math.max(5, soon));
  return { shown, more: coming.length - shown.length };
}
