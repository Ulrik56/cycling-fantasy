import React, { useState } from 'react';
import { supabase, run, errorText } from './supabase';
import { KINDS } from './MeldFejl';

const when = (iso) => new Date(iso).toLocaleString('da-DK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Fejlmeldinger({ reports, profiles, onChange }) {
  const [showDone, setShowDone] = useState(false);
  const [error, setError] = useState('');
  const open = reports.filter((r) => !r.resolved_at);
  const list = showDone ? reports : open;
  const names = Object.fromEntries(profiles.map((p) => [p.user_id, p.display_name]));
  const resolve = async (r) => {
    setError('');
    try { await run(supabase.rpc('admin_resolve_report', { p_id: r.id, p_done: !r.resolved_at })); await onChange(); } catch (e) { setError(errorText(e)); }
  };
  return (
    <div className="cf-panel">
      <h2>Fejlmeldinger ({open.length})</h2>
      {error && <p className="cf-error" role="alert">{error}</p>}
      {!list.length && <p>Der er ingen åbne fejlmeldinger.</p>}
      <ul className="cf-reports">
        {list.map((r) => (
          <li key={r.id}>
            <strong>{KINDS[r.kind]}{r.rider && `: ${r.rider}`}</strong>
            <p>{r.message}</p>
            <small>{names[r.user_id] || 'Ukendt'} · {when(r.created_at)}</small>
            <button type="button" className="cf-secondary" onClick={() => resolve(r)}>{r.resolved_at ? 'Åbn igen' : 'Markér som løst'}</button>
          </li>
        ))}
      </ul>
      {reports.length > open.length && <button type="button" className="cf-link" onClick={() => setShowDone(!showDone)}>{showDone ? 'Skjul løste' : `Vis løste (${reports.length - open.length})`}</button>}
    </div>
  );
}
