import React, { useState } from 'react';
import { supabase, run, errorText } from './supabase';
import Fejlmeldinger from './Fejlmeldinger';
import Drift from './Drift';

// datetime-local arbejder i telefonens/computerens egen tid
const toLocalInput = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function Vindue({ w, busy, onSave }) {
  const [opens, setOpens] = useState(toLocalInput(w.opens_at));
  const [closes, setCloses] = useState(toLocalInput(w.closes_at));
  return (
    <form className="cf-window" onSubmit={(e) => { e.preventDefault(); onSave(w, new Date(opens), new Date(closes)); }}>
      <h3>{w.name}</h3>
      <label>Åbner<input type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} required /></label>
      <label>Lukker<input type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} required /></label>
      <button className="cf-secondary" disabled={busy}>Gem {w.name}</button>
    </form>
  );
}

export default function Admin({ season, windows, riderCount, reports, status, profiles, onChange }) {
  const [budget, setBudget] = useState(season.budget);
  const [size, setSize] = useState(season.team_size);
  const [deadline, setDeadline] = useState(toLocalInput(season.deadline));
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const attempt = async (fn) => {
    setBusy(true); setMessage(null);
    try { setMessage({ ok: true, text: await fn() }); } catch (e) { setMessage({ text: errorText(e) }); }
    setBusy(false);
  };

  const saveSeason = (e) => {
    e.preventDefault();
    const when = new Date(deadline);
    if (when <= new Date() && !window.confirm('Deadline er i fortiden. Holdene låses med det samme og kan ikke åbnes igen. Fortsæt?')) return;
    attempt(async () => {
      await run(supabase.rpc('admin_set_season', { p_season: season.year, p_budget: Number(budget), p_team_size: Number(size), p_deadline: when.toISOString() }));
      await onChange();
      return 'Sæsonen er gemt.';
    });
  };

  const saveWindow = (w, opens, closes) => attempt(async () => {
    await run(supabase.rpc('admin_set_window', { p_id: w.id, p_opens: opens.toISOString(), p_closes: closes.toISOString() }));
    await onChange();
    return `Transfervinduet før ${w.name} er gemt.`;
  });

  return (
    <>
      <Drift status={status} />
      <Fejlmeldinger reports={reports} profiles={profiles} onChange={onChange} />
      {message && <p className={message.ok ? 'cf-ok' : 'cf-error'} role="status">{message.text}</p>}
      <form className="cf-panel" onSubmit={saveSeason}>
        <h2>Regler</h2>
        <label>Deadline<input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} required /></label>
        <label>Budget<input type="number" min="1" value={budget} onChange={(e) => setBudget(e.target.value)} required /></label>
        <label>Ryttere pr. hold<input type="number" min="1" value={size} onChange={(e) => setSize(e.target.value)} required /></label>
        <button className="cf-primary" disabled={busy}>Gem regler</button>
      </form>
      <div className="cf-panel">
        <h2>Transfervinduer</h2>
        {windows.map((w) => <Vindue key={w.id} w={w} busy={busy} onSave={saveWindow} />)}
      </div>
      <div className="cf-panel">
        <h2>Ryttere og priser</h2>
        <p>Der er {riderCount} ryttere i spillet. Nye ryttere og holdskift hentes fra UCI hver aften hele året. Priserne låses ved deadline.</p>
      </div>
    </>
  );
}
