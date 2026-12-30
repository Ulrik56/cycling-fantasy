import React, { useMemo, useState } from 'react';
import { countryName } from '../Flag';
import { searchKey } from './Rytter';
import { SEASON } from './config';

const NONE = '-';
const EMPTY = { query: '', team: '', nation: '' };
const byName = (a, b) => a.localeCompare(b, 'da');

// Søgning, hold og nationalitet. Bruges både i holdvælgeren og på rytterlisten.
export function useFiltre(riders) {
  const [filter, setFilter] = useState(EMPTY);
  const teams = useMemo(() => [...new Set(riders.filter((r) => r.registered && r.team).map((r) => r.team))].sort(byName), [riders]);
  const nations = useMemo(() => [...new Set(riders.map((r) => r.nation || '***'))]
    .map((code) => [code, countryName(code)]).sort((a, b) => byName(a[1], b[1])), [riders]);
  const visible = useMemo(() => {
    const q = searchKey(filter.query.trim());
    return riders.filter((r) => (!q || searchKey(`${r.name} ${r.registered ? r.team || '' : ''}`).includes(q))
      && (!filter.team || (filter.team === NONE ? !r.registered : r.registered && r.team === filter.team))
      && (!filter.nation || (r.nation || '***') === filter.nation));
  }, [riders, filter]);
  return { filter, setFilter, teams, nations, visible, active: Boolean(filter.query || filter.team || filter.nation), reset: () => setFilter(EMPTY) };
}

export function Filtre({ filtre, children }) {
  const { filter, setFilter, teams, nations, active, reset } = filtre;
  const set = (key) => (e) => { const { value } = e.target; setFilter((f) => ({ ...f, [key]: value })); };
  return (
    <div className="cf-filters">
      <input type="search" aria-label="Søg rytter eller hold" placeholder="Søg rytter eller hold" value={filter.query} onChange={set('query')}
        onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
      <select aria-label="Hold" value={filter.team} onChange={set('team')}>
        <option value="">Alle hold</option>
        <option value={NONE}>Intet hold bekræftet {SEASON}</option>
        {teams.map((t) => <option key={t}>{t}</option>)}
      </select>
      <select aria-label="Nationalitet" value={filter.nation} onChange={set('nation')}>
        <option value="">Alle nationer</option>
        {nations.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </select>
      {children}
      {active && <button type="button" onClick={reset}>Nulstil</button>}
    </div>
  );
}
