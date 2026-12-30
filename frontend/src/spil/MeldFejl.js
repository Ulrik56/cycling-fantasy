import React, { useEffect, useRef, useState } from 'react';
import { supabase, run, errorText } from './supabase';
import { SEASON } from './config';

export const KINDS = {
  mangler: 'En rytter mangler',
  point: 'En rytters UCI-point er forkerte',
  rytter: 'Forkert hold, nation eller navn',
  andet: 'Andet',
};

export default function MeldFejl({ rider, onClose }) {
  const dialog = useRef(null);
  const [kind, setKind] = useState(rider ? 'point' : 'mangler');
  const [name, setName] = useState(rider || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState('klar'); // klar, sender, sendt

  useEffect(() => { const el = dialog.current; el.showModal(); return () => el.close(); }, []);

  const send = async (e) => {
    e.preventDefault();
    setState('sender'); setError('');
    try {
      await run(supabase.rpc('submit_report', { p_kind: kind, p_rider: name, p_message: message }));
      setState('sendt');
    } catch (err) { setError(errorText(err)); setState('klar'); }
  };

  return (
    <dialog ref={dialog} className="cf-dialog" aria-labelledby="fejl-titel" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {state === 'sendt' ? (
        <>
          <h2 id="fejl-titel">Tak for hjælpen</h2>
          <p>Din fejlmelding er sendt til administratoren.</p>
          <button type="button" className="cf-primary" onClick={onClose}>Luk</button>
        </>
      ) : (
        <form onSubmit={send}>
          <h2 id="fejl-titel">Meld en fejl</h2>
          <label>Hvad er galt?
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(KINDS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          {kind === 'point' && (
            <p className="cf-note">Alle ryttere er fratrukket de strafpoint, de har fået af UCI i løbet af året. Prisen i {SEASON} er mindst 100.</p>
          )}
          {kind !== 'andet' && <label>Rytter<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>}
          <label>Beskriv fejlen<textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} minLength={5} maxLength={1000} required
            placeholder={kind === 'point' ? 'Hvad burde der stå, og hvor har du set det?' : ''} /></label>
          {error && <p className="cf-error" role="alert">{error}</p>}
          <div className="cf-actions">
            <button type="button" className="cf-secondary" onClick={onClose}>Annuller</button>
            <button className="cf-primary" disabled={state === 'sender'}>{state === 'sender' ? 'Sender…' : 'Send'}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
