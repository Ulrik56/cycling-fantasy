import React, { useMemo, useState } from 'react';
import { RytterKnap, num, searchKey } from './Rytter';

const STEP = 100;
const NONE = '-';

export default function Ryttere({ riders, onOpen }) {
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('');
  const [shown, setShown] = useState(STEP);
  const teams = useMemo(() => [...new Set(riders.filter((r) => r.registered && r.team).map((r) => r.team))].sort((a, b) => a.localeCompare(b, 'da')), [riders]);
  const q = searchKey(query.trim());
  const visible = riders.filter((r) => (!q || searchKey(r.name).includes(q)) && (!team || (team === NONE ? !r.registered : r.registered && r.team === team)));
  return (
    <>
      <div className="cf-filters">
        <input type="search" aria-label="Søg rytter" placeholder="Søg rytter" value={query} onChange={(e) => { setQuery(e.target.value); setShown(STEP); }} />
        <select aria-label="Hold" value={team} onChange={(e) => { setTeam(e.target.value); setShown(STEP); }}>
          <option value="">Alle hold</option>
          <option value={NONE}>Ikke på et 2027-hold endnu</option>
          {teams.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <p className="cf-muted">{num(visible.length)} {visible.length === 1 ? 'rytter' : 'ryttere'}. Tallet er prisen.</p>
      <ul className="cf-list">
        {visible.slice(0, shown).map((r) => (
          <li key={r.id} className="cf-row"><RytterKnap rider={r} onOpen={onOpen} /><span className="cf-price">{num(r.price)}</span></li>
        ))}
      </ul>
      {visible.length > shown && <button className="cf-secondary cf-more" onClick={() => setShown(shown + STEP)}>Vis flere</button>}
      {!visible.length && <p className="cf-wait">Ingen ryttere passer til din søgning.</p>}
    </>
  );
}
