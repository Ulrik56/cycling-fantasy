// Et ufærdigt hold ligger kun i spillerens egen browser. Det er først med i spillet, når det er gemt med alle ryttere.
const key = (season, user) => `cf-hold-${season}-${user}`;
export const readDraft = (season, user, riders) => {
  try {
    const d = JSON.parse(localStorage.getItem(key(season, user)));
    if (!d || !Array.isArray(d.riders)) return null;
    const known = new Set(riders.map((r) => r.id));
    return { name: String(d.name || ''), riders: d.riders.filter((id) => known.has(id)) };
  } catch (e) { return null; }
};
export const writeDraft = (season, user, draft) => {
  try {
    if (draft) localStorage.setItem(key(season, user), JSON.stringify(draft)); else localStorage.removeItem(key(season, user));
  } catch (e) { /* privat vindue */ }
};
