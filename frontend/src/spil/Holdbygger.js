import React, { useEffect, useMemo, useState } from 'react';
import { supabase, run, errorText } from './supabase';
import { RytterKnap, num, searchKey } from './Rytter';

export default function Holdbygger({ season, riders, team, picks, locked, onSaved, onOpen }) {
  const [chosen, setChosen] = useState(() => new Set(picks));
  const [name, setName] = useState(team?.name || '');
  const [query, setQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(locked);
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const spent = useMemo(() => riders.reduce((sum, r) => sum + (chosen.has(r.id) ? r.price : 0), 0), [riders, chosen]);
  const left = season.budget - spent;
  const full = chosen.size >= season.team_size;
  const dirty = !locked && (name.trim() !== (team?.name || '')
    || chosen.size !== picks.length || picks.some((id) => !chosen.has(id)));

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const q = searchKey(query.trim());
  const visible = riders.filter((r) => (!q || searchKey(`${r.name} ${r.team || ''}`).includes(q))
    && (!onlyMine || chosen.has(r.id))
    && (!onlyAffordable || chosen.has(r.id) || (r.price <= left && !full)));

  const toggle = (id) => {
    setMessage(null);
    setChosen((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setMessage(null);
    try {
      const complete = await run(supabase.rpc('save_team', { p_season: season.year, p_name: name, p_riders: [...chosen] }));
      setMessage({ ok: true, text: complete ? 'Holdet er gemt og klar.' : `Kladden er gemt. Du mangler ${season.team_size - chosen.size} ryttere.` });
      await onSaved();
    } catch (err) { setMessage({ text: errorText(err) }); }
    setBusy(false);
  };

  if (!riders.length) return <div className="cf-panel"><h2>Rytterne er på vej</h2><p>Administratoren har ikke lagt årets ryttere ind endnu.</p></div>;
  if (locked && !team) return <div className="cf-panel"><p>Du nåede ikke at oprette et hold inden deadline.</p></div>;

  return (
    <form onSubmit={save}>
      {locked ? <h2>{team.name}</h2> : (
        <label className="cf-teamname">Holdnavn<input value={name} onChange={(e) => { setName(e.target.value); setMessage(null); }} minLength={2} maxLength={40} required /></label>
      )}
      {!locked && (
        <div className="cf-filters">
          <input type="search" aria-label="Søg rytter eller hold" placeholder="Søg rytter eller hold" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
          <button type="button" aria-pressed={onlyMine} onClick={() => setOnlyMine(!onlyMine)}>Valgte</button>
          <button type="button" aria-pressed={onlyAffordable} onClick={() => setOnlyAffordable(!onlyAffordable)}>Har råd til</button>
        </div>
      )}
      <ul className="cf-list">
        {visible.map((r) => {
          const on = chosen.has(r.id);
          const blocked = !on && (full || r.price > left);
          return (
            <li key={r.id} className="cf-row" data-on={on || undefined} data-blocked={(!locked && blocked) || undefined}>
              <RytterKnap rider={r} onOpen={onOpen} />
              {locked ? <span className="cf-price">{num(r.price)}</span> : (
                <button type="button" className="cf-pick" aria-pressed={on} aria-label={`Vælg ${r.name}, ${num(r.price)} point`} disabled={blocked} onClick={() => toggle(r.id)}>
                  <span className="cf-price">{num(r.price)}</span>
                  <span className="cf-mark" aria-hidden="true">{on ? '✓' : '+'}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!visible.length && <p className="cf-wait">Ingen ryttere passer til dit valg.</p>}
      <div className="cf-bar">
        <div className="cf-meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (spent / season.budget) * 100)}%` }} /></div>
        {message && <p className={message.ok ? 'cf-ok' : 'cf-error'} role="status">{message.text}</p>}
        <div className="cf-barrow">
          <div><strong>{num(left)}</strong><small>point tilbage</small></div>
          <div><strong>{chosen.size}/{season.team_size}</strong><small>ryttere</small></div>
          {!locked && <button className="cf-primary" disabled={busy || !dirty}>{busy ? 'Gemmer…' : dirty ? (full ? 'Gem hold' : 'Gem kladde') : 'Gemt'}</button>}
        </div>
      </div>
    </form>
  );
}
