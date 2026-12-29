import React from 'react';
import { num } from './Rytter';

export default function Hold({ teams, profiles, riders, picks, locked, onOpen }) {
  const owner = Object.fromEntries(profiles.map((p) => [p.user_id, p.display_name]));
  const byId = new Map(riders.map((r) => [r.id, r]));
  if (!teams.length) return <div className="cf-panel"><p>Ingen har oprettet et hold endnu.</p></div>;
  return (
    <>
      {!locked && <p>Rytterne bliver synlige for alle, når deadline er passeret.</p>}
      <ul className="cf-list">
        {teams.map((t) => {
          const head = <><span className="cf-name">{t.name}<small>{owner[t.user_id]}</small></span><span className={t.is_complete ? 'cf-ok' : 'cf-muted'}>{t.is_complete ? 'Klar' : 'Kladde'}</span></>;
          if (!locked) return <li key={t.id} className="cf-team">{head}</li>;
          const list = picks.filter((p) => p.team_id === t.id).map((p) => byId.get(p.rider_id)).filter(Boolean).sort((a, b) => b.price - a.price);
          return (
            <li key={t.id}><details>
              <summary className="cf-team">{head}</summary>
              <ol className="cf-picks">{list.map((r) => <li key={r.id}><button type="button" className="cf-link" disabled={!r.cyclist_id} onClick={() => onOpen(r.cyclist_id)}>{r.name}</button><span>{num(r.price)}</span></li>)}</ol>
            </details></li>
          );
        })}
      </ul>
    </>
  );
}
