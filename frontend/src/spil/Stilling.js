import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { SEASON } from './config';
import { supabase, run, errorText } from './supabase';
import { NeoPro, num } from './Rytter';
import { Maerke } from './Maaler';
import Flag from '../Flag';
import { standings } from './sammentaelling';

const time = (iso) => new Date(iso).toLocaleString('da-DK', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Copenhagen' });
const Gain = ({ value }) => <span className={value > 0 ? 'cf-ok' : value < 0 ? 'cf-error' : 'cf-muted'}>{value > 0 ? '+' : ''}{num(value)}</span>;

export default function Stilling({ teams, profiles, riders, picks, locked, userId, onOpen }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setData(await run(supabase.rpc('get_rider_points', { p_season: SEASON }))); } catch (e) { setError(errorText(e)); }
  }, []);
  useEffect(() => { if (locked) load(); }, [locked, load]);
  const rows = useMemo(() => (data ? standings({ teams, picks, riders, points: data.riders }) : []), [data, teams, picks, riders]);
  const owner = Object.fromEntries(profiles.map((p) => [p.user_id, p.display_name]));

  if (!locked) {
    return (
      <div className="cf-panel">
        <h2>Stillingen åbner efter deadline</h2>
        <p>Så kan du følge, hvem der fører, og se alles ryttere. Et hold får de UCI-point, rytterne kører ind fra 1. januar {SEASON}, minus strafpoint.</p>
      </div>
    );
  }
  if (error) return <div className="cf-panel"><p className="cf-error" role="alert">{error}</p><button type="button" className="cf-primary" onClick={load}>Prøv igen</button></div>;
  if (!data) return <p className="cf-wait">Henter…</p>;
  if (!rows.length) return <div className="cf-panel"><p>Ingen nåede at sætte et hold.</p></div>;
  return (
    <>
      <p className="cf-muted">UCI-point fra 1. januar {SEASON} minus strafpoint. Opdateres hver aften{data.updated && <>, senest {time(data.updated)}</>}.</p>
      <div className="cf-standhead" aria-hidden="true"><span>Nr.</span><span>Hold</span><span>Siden i går</span><span>Point</span></div>
      <ol className="cf-list">
        {rows.map(({ team, list, rank, points, gain }) => (
          <li key={team.id} data-me={team.user_id === userId || undefined}><details>
            <summary className="cf-stand">
              <span className="cf-rank" data-top={rank <= 3 || undefined}>{rank}</span>
              <span className="cf-name">{team.name}<small>{owner[team.user_id]}</small></span>
              <Gain value={gain} />
              <strong>{num(points)}</strong>
            </summary>
            <ul className="cf-standteam">
              {list.map(({ rider, points: p, gain: g, penalty }) => (
                <li key={rider.id}>
                  <Flag nation={rider.nation} />
                  <span className="cf-name">
                    <button type="button" className="cf-link" disabled={!rider.cyclist_id} onClick={() => onOpen(rider.cyclist_id)}>{rider.name}</button>
                    {rider.neo && <> <NeoPro /></>}
                    {' '}<Maerke price={rider.price} points={Number(p)} />
                    {penalty > 0 && <small>Fratrukket {num(penalty)} strafpoint</small>}
                  </span>
                  <Gain value={g} />
                  <strong>{num(p)}</strong>
                </li>
              ))}
            </ul>
          </details></li>
        ))}
      </ol>
    </>
  );
}
