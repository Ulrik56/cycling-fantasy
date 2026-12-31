import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SEASON } from './config';
import { supabase, run, errorText } from './supabase';
import Flag, { countryName } from '../Flag';
import { Maaler } from './Maaler';
import { NeoPro, num, teamText } from './Rytter';
import { stageLabel, groupResults, bestResults, rankText, age, dateText, periodText } from './resultater';

function Resultater({ results }) {
  return groupResults(results).map((race) => (
    <section key={race.id} className="cf-race">
      <h4>
        <span>{race.name}<small>{periodText(race.from, race.to)}{race.class && ` · ${race.class}`}</small></span>
        {race.points > 0 && <strong>{num(race.points)}</strong>}
      </h4>
      <ul>
        {race.rows.map((r) => (
          <li key={r.key}>
            <span>{r.label}{r.jersey > 0 && <small>heraf {num(r.jersey)} for førertrøjen</small>}</span>
            <span className="cf-rank" data-top={(r.rank && r.rank <= 3) || undefined}>{rankText(r)}</span>
            <span className="cf-points">{r.points > 0 ? num(r.points) : ''}</span>
          </li>
        ))}
      </ul>
    </section>
  ));
}

export default function Profil({ id, rider, started, onClose, onReport }) {
  const dialog = useRef(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [year, setYear] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      const d = await run(supabase.rpc('get_cyclist', { p_id: id }));
      if (!d) throw new Error('Rytteren findes ikke.');
      setData(d);
      setYear(d.years[0]?.year ?? SEASON);
    } catch (e) { setError(errorText(e)); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; el.close(); };
  }, []);

  const name = data?.name || rider?.name || 'Rytter';
  const team = data?.squads.find((s) => s.season === SEASON);
  const years = data ? [...new Set([SEASON, ...data.years.map((y) => y.year)])].sort((a, b) => b - a) : [];
  const stats = data?.years.find((y) => y.year === year);
  const results = data?.results.filter((r) => r.year === year) || [];
  const best = bestResults(results);

  return (
    <dialog ref={dialog} className="cf-profile" aria-labelledby="profil-navn" onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === dialog.current) onClose(); }}>
      <div className="cf-profile-body">
        <div className="cf-profile-top">
          {(data || rider) && <Flag nation={data ? data.nation : rider.nation} />}
          <div>
            <h2 id="profil-navn">{name}{rider?.neo && <> <NeoPro /></>}</h2>
            <p>{rider ? teamText(rider) : data && teamText({ registered: Boolean(team), team: team?.team })}</p>
            {data && <p className="cf-muted">{[countryName(data.nation), data.birth_date && `${age(data.birth_date)} år`].filter(Boolean).join(' · ')}</p>}
          </div>
          <button type="button" className="cf-close" aria-label="Luk profil" onClick={onClose}>✕</button>
        </div>
        {rider && <p className="cf-profile-price">Pris i {SEASON} <strong>{num(rider.price)}</strong></p>}
        {started && rider && data && <Maaler price={rider.price} points={Number(data.years.find((y) => y.year === SEASON)?.points) || 0} />}

        {error && <><p className="cf-error" role="alert">{error}</p><button type="button" className="cf-primary" onClick={load}>Prøv igen</button></>}
        {!data && !error && <p className="cf-wait">Henter…</p>}
        {data && (
          <>
            <div className="cf-tabs">
              {years.map((y) => <button type="button" key={y} aria-current={y === year ? 'true' : undefined} onClick={() => setYear(y)}>{y}</button>)}
            </div>
            <dl className="cf-stats">
              {[['UCI-point', stats?.points], ['Sejre', stats?.wins], ['Top 3', stats?.podiums], ['Løbsdage', stats?.days]].map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{num(value || 0)}</dd></div>
              ))}
            </dl>
            {stats?.penalty > 0 && <p className="cf-muted">Der er trukket {num(stats.penalty)} strafpoint fra.</p>}
            {!results.length && <p className="cf-wait">Ingen resultater i {year}{year === SEASON ? ' endnu' : ''}.</p>}
            {best.length > 0 && (
              <>
                <h3>Flest point</h3>
                <ol className="cf-best">
                  {best.map((r) => (
                    <li key={`${r.stage_id}-${r.classification}`}>
                      <span>{r.race}<small>{stageLabel(r)} · {dateText(r.date)}</small></span>
                      <span className="cf-rank" data-top={(r.rank && r.rank <= 3) || undefined}>{rankText(r)}</span>
                      <span className="cf-points">{num(r.points)}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {results.length > 0 && <><h3>Alle resultater</h3><Resultater results={results} /></>}
            <p className="cf-muted cf-source">Resultater og point: UCI. Strafpoint fra UCI er trukket fra.</p>
            <button type="button" className="cf-link" onClick={() => onReport(name)}>Meld en fejl om rytteren</button>
          </>
        )}
      </div>
    </dialog>
  );
}
