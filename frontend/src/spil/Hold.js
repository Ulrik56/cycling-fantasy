import React from 'react';

// Vises kun før deadline. Derefter tager Stilling over.
export default function Hold({ teams, profiles }) {
  const owner = Object.fromEntries(profiles.map((p) => [p.user_id, p.display_name]));
  if (!teams.length) return <div className="cf-panel"><p>Ingen har oprettet et hold endnu.</p></div>;
  return (
    <>
      <p>Rytterne bliver synlige for alle, når deadline er passeret.</p>
      <ul className="cf-list">
        {teams.map((t) => (
          <li key={t.id} className="cf-team">
            <span className="cf-name">{t.name}<small>{owner[t.user_id]}</small></span>
            <span className={t.is_complete ? 'cf-ok' : 'cf-muted'}>{t.is_complete ? 'Klar' : 'Kladde'}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
