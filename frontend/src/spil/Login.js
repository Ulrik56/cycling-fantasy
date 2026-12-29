import React, { useState } from 'react';
import { supabase, errorText } from './supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => (
    /error(_code)?=/.test(window.location.hash) ? 'Linket er udløbet eller allerede brugt. Bed om et nyt.' : ''
  ));

  const attempt = async (fn, after) => {
    setBusy(true); setError('');
    try {
      const { error: e } = await fn();
      if (e) setError(errorText(e)); else after?.();
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const send = (e) => {
    e.preventDefault();
    attempt(() => supabase.auth.signInWithOtp({
      email: email.trim(), options: { emailRedirectTo: window.location.origin },
    }), () => setSent(true));
  };
  const verify = (e) => {
    e.preventDefault();
    attempt(() => supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' }));
  };

  if (sent) {
    return (
      <form className="cf-panel cf-narrow" onSubmit={verify}>
        <h2>Tjek din mail</h2>
        <p>Vi har sendt en mail til <strong>{email}</strong>. Skriv koden fra mailen her, eller tryk på linket i den.</p>
        <label>Kode<input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" required /></label>
        {error && <p className="cf-error" role="alert">{error}</p>}
        <button className="cf-primary" disabled={busy}>{busy ? 'Logger ind…' : 'Log ind'}</button>
        <button type="button" className="cf-link" onClick={() => { setSent(false); setCode(''); setError(''); }}>Brug en anden mail, eller send igen</button>
      </form>
    );
  }
  return (
    <form className="cf-panel cf-narrow" onSubmit={send}>
      <h2>Log ind</h2>
      <p>Skriv din mail, så sender vi dig en kode. Du skal ikke huske en adgangskode.</p>
      <label>Mail<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
      {error && <p className="cf-error" role="alert">{error}</p>}
      <button className="cf-primary" disabled={busy}>{busy ? 'Sender…' : 'Send kode'}</button>
    </form>
  );
}
