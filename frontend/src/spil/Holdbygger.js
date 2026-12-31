import React, { useEffect, useMemo, useState } from 'react';
import { supabase, run, errorText } from './supabase';
import Flag from '../Flag';
import { RytterKnap, num } from './Rytter';
import { Filtre, useFiltre } from './Filtre';
import { readDraft, writeDraft } from './kladde';

export default function Holdbygger({ season, riders, team, picks, locked, userId, onSaved, onOpen }) {
  const [draft] = useState(() => (locked ? null : readDraft(season.year, userId, riders)));
  const [chosen, setChosen] = useState(() => new Set(draft ? draft.riders : picks));
  const [name, setName] = useState(draft ? draft.name : team?.name || '');
  const filtre = useFiltre(riders);
  const [open, setOpen] = useState(false); // kun på små skærme, hvor holdet er foldet sammen
  const [onlyAffordable, setOnlyAffordable] = useState(false);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const mine = useMemo(() => riders.filter((r) => chosen.has(r.id)), [riders, chosen]); // dyreste først
  const spent = mine.reduce((sum, r) => sum + r.price, 0);
  const left = season.budget - spent;
  const missing = season.team_size - chosen.size;
  const full = missing <= 0;
  const ready = missing === 0 && left >= 0;
  const dirty = !locked && (name.trim() !== (team?.name || '')
    || chosen.size !== picks.length || picks.some((id) => !chosen.has(id)));

  useEffect(() => {
    if (!locked) writeDraft(season.year, userId, dirty ? { name, riders: [...chosen] } : null);
  }, [locked, dirty, name, chosen, season.year, userId]);

  const visible = filtre.visible.filter((r) => !onlyAffordable || chosen.has(r.id) || (r.price <= left && !full));

  const toggle = (id) => {
    setMessage(null);
    setChosen((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setMessage(null);
    try {
      await run(supabase.rpc('save_team', { p_season: season.year, p_name: name, p_riders: [...chosen] }));
      setMessage({ ok: true, text: 'Holdet er gemt og klar. Du kan ændre det frem til deadline.' });
      await onSaved();
    } catch (err) { setMessage({ text: errorText(err) }); }
    setBusy(false);
  };

  const status = !dirty ? null
    : left < 0 ? `Holdet er ${num(-left)} point for dyrt.`
      : missing > 0 ? `Vælg ${missing} ${missing === 1 ? 'rytter' : 'ryttere'} mere. ${team ? 'Indtil du gemmer, gælder dit gamle hold.' : `Holdet er først med, når alle ${season.team_size} er valgt og gemt.`}`
        : missing < 0 ? `Du har ${-missing} for mange ryttere.`
          : 'Alle ryttere er valgt. Husk at gemme.';

  if (!riders.length) return <div className="cf-panel"><h2>Rytterne er på vej</h2><p>Administratoren har ikke lagt årets ryttere ind endnu.</p></div>;
  if (locked && !team) return <div className="cf-panel"><p>Du nåede ikke at oprette et hold inden deadline.</p></div>;

  if (locked) {
    return (
      <>
        <h2>{team.name}</h2>
        <ul className="cf-list">
          {mine.map((r) => <li key={r.id} className="cf-row"><RytterKnap rider={r} onOpen={onOpen} /><span className="cf-price">{num(r.price)}</span></li>)}
        </ul>
      </>
    );
  }

  return (
    <form className="cf-build" onSubmit={save}>
      <div>
        <Filtre filtre={filtre}>
          <button type="button" aria-pressed={onlyAffordable} onClick={() => setOnlyAffordable(!onlyAffordable)}>Har råd til</button>
        </Filtre>
        <ul className="cf-list">
          {visible.map((r) => {
            const on = chosen.has(r.id);
            const blocked = !on && (full || r.price > left);
            return (
              <li key={r.id} className="cf-row" data-on={on || undefined} data-blocked={blocked || undefined}>
                <RytterKnap rider={r} onOpen={onOpen} />
                <button type="button" className="cf-pick" aria-pressed={on} aria-label={`Vælg ${r.name}, ${num(r.price)} point`} disabled={blocked} onClick={() => toggle(r.id)}>
                  <span className="cf-price">{num(r.price)}</span>
                  <span className="cf-mark" aria-hidden="true">{on ? '✓' : '+'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {!visible.length && <p className="cf-wait">Ingen ryttere passer til dit valg.</p>}
      </div>

      <aside className="cf-side" aria-label="Dit hold" data-open={open || undefined}>
        <div className="cf-meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (spent / season.budget) * 100)}%` }} /></div>
        <div className="cf-side-team" id="dit-hold">
          <label className="cf-teamname">Holdnavn<input value={name} onChange={(e) => { setName(e.target.value); setMessage(null); }} minLength={2} maxLength={40} required
            onInvalid={() => setOpen(true)} /></label>
          {mine.length ? (
            <ol>
              {mine.map((r) => (
                <li key={r.id}>
                  <Flag nation={r.nation} />
                  <button type="button" className="cf-side-name" disabled={!r.cyclist_id} onClick={() => onOpen(r.cyclist_id)}>{r.name}</button>
                  <span className="cf-price">{num(r.price)}</span>
                  <button type="button" className="cf-remove" aria-label={`Fjern ${r.name}`} onClick={() => toggle(r.id)}>✕</button>
                </li>
              ))}
            </ol>
          ) : <p className="cf-muted">Tryk på + ud for en rytter for at sætte ham på holdet.</p>}
        </div>
        {message && <p className={message.ok ? 'cf-ok' : 'cf-error'} role="status">{message.text}</p>}
        {!message && status && <p className={left < 0 ? 'cf-error' : 'cf-muted'}>{status}</p>}
        <div className="cf-barrow">
          <div><strong>{num(left)}</strong><small>point tilbage</small></div>
          <div><strong>{chosen.size}/{season.team_size}</strong><small>ryttere</small></div>
          <button type="button" className="cf-secondary cf-toggle" aria-expanded={open} aria-controls="dit-hold" onClick={() => setOpen(!open)}>{open ? 'Skjul' : 'Se hold'}</button>
          <button className="cf-primary" disabled={busy || !dirty || !ready}>{busy ? 'Gemmer…' : dirty || !team ? 'Gem hold' : 'Gemt'}</button>
        </div>
      </aside>
    </form>
  );
}
