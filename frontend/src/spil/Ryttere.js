import React, { useEffect, useMemo, useState } from 'react';
import { RytterKnap, num } from './Rytter';
import { Maerke } from './Maaler';
import { Filtre, useFiltre } from './Filtre';

const STEP = 100;

// points kommer først efter deadline.
export default function Ryttere({ riders, points, onOpen }) {
  const filtre = useFiltre(riders);
  const { visible, filter } = filtre;
  const score = useMemo(() => new Map((points || []).map((p) => [p.id, Number(p.points)])), [points]);
  const [shown, setShown] = useState(STEP);
  useEffect(() => { setShown(STEP); }, [filter]);
  return (
    <>
      <Filtre filtre={filtre} />
      <p className="cf-muted">{num(visible.length)} {visible.length === 1 ? 'rytter' : 'ryttere'}. Tallet er prisen.{points && ' Mærket viser, hvor meget af prisen han har kørt hjem.'}</p>
      <ul className="cf-list">
        {visible.slice(0, shown).map((r) => (
          <li key={r.id} className="cf-row"><RytterKnap rider={r} onOpen={onOpen} />{points && <Maerke price={r.price} points={score.get(r.id) || 0} />}<span className="cf-price">{num(r.price)}</span></li>
        ))}
      </ul>
      {visible.length > shown && <button className="cf-secondary cf-more" onClick={() => setShown(shown + STEP)}>Vis flere</button>}
      {!visible.length && <p className="cf-wait">Ingen ryttere passer til din søgning.</p>}
    </>
  );
}
