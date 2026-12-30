import React, { useEffect, useState } from 'react';
import { RytterKnap, num } from './Rytter';
import { Filtre, useFiltre } from './Filtre';

const STEP = 100;

export default function Ryttere({ riders, onOpen }) {
  const filtre = useFiltre(riders);
  const { visible, filter } = filtre;
  const [shown, setShown] = useState(STEP);
  useEffect(() => { setShown(STEP); }, [filter]);
  return (
    <>
      <Filtre filtre={filtre} />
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
