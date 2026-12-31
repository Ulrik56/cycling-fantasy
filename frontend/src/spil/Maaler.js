import React from 'react';
import { num } from './Rytter';
import { TRIN, investering, gange } from './investering';

const pct = (n) => `${Math.round(n * 100)} %`;

// Det korte mærke til lister.
export function Maerke({ price, points }) {
  const { paid, trin } = investering(price, points);
  return <span className="cf-badge" data-trin={trin.id} title={`${trin.name}: ${num(points)} point for en pris på ${num(price)}`}><span aria-hidden="true">{trin.emoji}</span> {gange(paid)}<span className="cf-sr"> {trin.name}</span></span>;
}

// Bjælken er fuld, når prisen er kørt hjem.
export function Maaler({ price, points }) {
  const { paid, trin } = investering(price, points);
  return (
    <div className="cf-invest" data-trin={trin.id}>
      <div className="cf-invest-bar" role="img" aria-label={`${pct(paid)} af prisen er kørt hjem.`}>
        <i style={{ width: `${Math.min(paid, 1) * 100}%` }} />
      </div>
      <div className="cf-invest-text">
        <span>{num(points)} af {num(price)}</span>
        <span className="cf-badge" data-trin={trin.id}><span aria-hidden="true">{trin.emoji}</span> {trin.name} {gange(paid)}</span>
      </div>
    </div>
  );
}

export function Forklaring() {
  return (
    <details className="cf-rules">
      <summary>Hvad betyder udtrykkene?</summary>
      <p>Bjælken viser, hvor meget af sin pris rytteren har kørt hjem. 1,0× betyder hele prisen.</p>
      <ul className="cf-trin">
        {TRIN.map((t) => <li key={t.id}><span className="cf-badge" data-trin={t.id}><span aria-hidden="true">{t.emoji}</span> {t.name}</span> {t.text}</li>)}
      </ul>
    </details>
  );
}
