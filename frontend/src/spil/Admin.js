import React, { useState } from 'react';
import { supabase, run, errorText } from './supabase';
import Fejlmeldinger from './Fejlmeldinger';

// datetime-local arbejder i telefonens/computerens egen tid
const toLocalInput = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export default function Admin({ season, riderCount, reports, profiles, onChange }) {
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

  return (
    <>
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
        <h2>Ryttere og priser</h2>
        <p>Der er {riderCount} ryttere i spillet. Ryttere, hold og priser hentes fra UCI hver aften frem til deadline.</p>
      </div>
    </>
  );
}
