import React, { useState } from 'react';
import { supabase, run, errorText } from './supabase';

const SHEET = 'https://docs.google.com/spreadsheets/d/1RfoTiYhMI-Yr7123evM4_PeSYn87W20UCBerhqV_Ztg/export?format=csv&gid=0';

// datetime-local arbejder i telefonens/computerens egen tid
const toLocalInput = (iso) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// En rytter pr. linje: "EFTERNAVN Fornavn;1234"
export const parseRiders = (text) => {
  const riders = []; const bad = [];
  text.split('\n').map((l) => l.trim()).filter(Boolean).forEach((line) => {
    const m = line.match(/^(.+?)\s*[;\t]\s*(\d+)$/);
    if (m) riders.push({ name: m[1], price: Number(m[2]) }); else bad.push(line);
  });
  return { riders, bad };
};

export default function Admin({ season, riderCount, onChange }) {
  const [text, setText] = useState('');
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

  const fromSheet = () => attempt(async () => {
    const res = await fetch(SHEET);
    if (!res.ok) throw new Error('Kunne ikke hente Google Sheet.');
    const lines = (await res.text()).split('\n').slice(1).map((l) => l.split(',').map((c) => c.trim().replace(/"/g, '')))
      .filter((c) => c[0]).map((c) => `${c[0]};${parseInt(c[1], 10) || 0}`);
    setText(lines.join('\n'));
    return `${lines.length} ryttere er hentet. Ret listen til, og tryk derefter Gem ryttere.`;
  });
  const importRiders = () => attempt(async () => {
    const { riders, bad } = parseRiders(text);
    if (bad.length) throw new Error(`Kan ikke læse denne linje: "${bad[0]}". Skriv den som NAVN;PRIS.`);
    const r = await run(supabase.rpc('admin_import_riders', { p_season: season.year, p_riders: riders }));
    await onChange();
    return `${r.new} nye ryttere, ${r.changed} priser ændret.${r.locked ? ` ${r.locked} priser er uændrede, fordi rytteren allerede er på et hold.` : ''}`;
  });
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
        <p>Der er {riderCount} ryttere i spillet. Skriv én pr. linje, fx <code>VINGEGAARD Jonas;4160</code>.</p>
        <button type="button" className="cf-secondary" disabled={busy} onClick={fromSheet}>Hent 2026-point fra jeres Google Sheet</button>
        <label>Ryttere<textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button type="button" className="cf-primary" disabled={busy || !text.trim()} onClick={importRiders}>Gem ryttere</button>
      </div>
    </>
  );
}
