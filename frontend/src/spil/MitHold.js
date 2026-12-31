import React, { useState } from 'react';
import { RytterKnap, num } from './Rytter';
import { standings } from './sammentaelling';
import { investering } from './investering';
import { Maaler, Forklaring } from './Maaler';

const Siden = ({ gain }) => (gain ? <small className={gain > 0 ? 'cf-ok' : 'cf-error'}>{gain > 0 ? '+' : ''}{num(gain)} siden i går</small> : null);

// Holdet, når sæsonen er i gang. Før deadline bruges Holdbygger.
export default function MitHold({ data, team, onOpen }) {
  const [sort, setSort] = useState('point');
  if (!team) return <div className="cf-panel"><p>Du nåede ikke at oprette et hold inden deadline.</p></div>;
  const rows = standings({ ...data, points: data.points || [] });
  const row = rows.find((r) => r.team.id === team.id);
  if (!row) return <h2>{team.name}</h2>;
  const price = row.list.reduce((n, x) => n + x.rider.price, 0);
  const list = sort === 'point' ? row.list
    : [...row.list].sort((a, b) => investering(b.rider.price, Number(b.points)).paid - investering(a.rider.price, Number(a.points)).paid);
  return (
    <div className="cf-col">
      <h2>{team.name}</h2>
      {!data.points ? <p className="cf-error" role="alert">Pointene kunne ikke hentes. Prøv at genindlæse siden.</p> : (
        <div className="cf-panel cf-myteam">
          <dl>
            <div><dt>Placering</dt><dd>{row.rank}<small> af {rows.length}</small></dd></div>
            <div><dt>Point</dt><dd>{num(row.points)}</dd></div>
            <div><dt>Siden i går</dt><dd>{row.gain > 0 ? '+' : ''}{num(row.gain)}</dd></div>
          </dl>
          <Maaler price={price} points={row.points} />
        </div>
      )}
      <Forklaring />
      <div className="cf-sides" role="group" aria-label="Rækkefølge">
        <button type="button" aria-pressed={sort === 'point'} onClick={() => setSort('point')}>Flest point</button>
        <button type="button" aria-pressed={sort === 'koeb'} onClick={() => setSort('koeb')}>Bedste køb</button>
      </div>
      <ul className="cf-list">
        {list.map(({ rider, points, gain }) => (
          <li key={rider.id} className="cf-mine-row">
            <div><RytterKnap rider={rider} onOpen={onOpen} /><span className="cf-mine-points"><strong>{num(Number(points))}</strong><Siden gain={Number(gain)} /></span></div>
            <Maaler price={rider.price} points={Number(points)} />
          </li>
        ))}
      </ul>
    </div>
  );
}
