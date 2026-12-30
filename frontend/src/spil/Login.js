import React, { useEffect, useRef, useState } from 'react';
import { supabase, errorText } from './supabase';
import Robotfilter from './Robotfilter';

export const MIN_PASSWORD = 8;

export function PasswordFelt({ label, value, onChange, isNew }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="cf-password">
      <label>{label}<input type={visible ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)}
        autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? MIN_PASSWORD : undefined} required /></label>
      <button type="button" className="cf-link" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? 'Skjul' : 'Vis'}</button>
      {isNew && <small>Mindst {MIN_PASSWORD} tegn.</small>}
    </div>
  );
}

// mode: login, opret, glemt. Efter opret og glemt sendes en kode (waiting).
export default function Login() {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [waiting, setWaiting] = useState(false);
  const robot = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => (
    /error(_code)?=/.test(window.location.hash) ? 'Linket er udløbet eller allerede brugt. Bed om et nyt.' : ''
  ));

  const go = (next) => { setMode(next); setWaiting(false); setPassword(''); setCode(''); setError(''); };
  const attempt = async (fn, after) => {
    setBusy(true); setError('');
    try {
      const { data, error: e } = await fn();
      if (e) setError(errorText(e)); else after?.(data);
    } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  const mail = email.trim();

  const submit = (e) => {
    e.preventDefault();
    if (mode === 'login') return attempt(async () => supabase.auth.signInWithPassword({ email: mail, password, options: { captchaToken: await robot.current.getToken() } }));
    if (mode === 'glemt') {
      return attempt(async () => supabase.auth.resetPasswordForEmail(mail, { redirectTo: window.location.origin, captchaToken: await robot.current.getToken() }), () => setWaiting(true));
    }
    return attempt(async () => supabase.auth.signUp({ email: mail, password, options: { emailRedirectTo: window.location.origin, captchaToken: await robot.current.getToken() } }), (data) => {
      // Findes brugeren i forvejen, svarer Supabase uden identiteter og sender ingen mail.
      if (data.user && !data.user.identities?.length) setError('Der findes allerede en bruger med den mail. Log ind, eller vælg "Glemt adgangskode".');
      else if (!data.session) setWaiting(true);
    });
  };
  // Efter en nulstillingskode viser Spil formularen til en ny adgangskode.
  const verify = (e) => {
    e.preventDefault();
    attempt(() => supabase.auth.verifyOtp({ email: mail, token: code.trim(), type: mode === 'glemt' ? 'recovery' : 'signup' }));
  };

  if (waiting) {
    return (
      <form className="cf-panel cf-narrow" onSubmit={verify}>
        <h2>Tjek din mail</h2>
        <p>{mode === 'glemt'
          ? <>Hvis <strong>{mail}</strong> er oprettet, har vi sendt en mail. Skriv koden fra den her, eller tryk på linket i mailen. Så kan du vælge en ny adgangskode.</>
          : <>Vi har sendt en mail til <strong>{mail}</strong>. Skriv koden fra den her, eller tryk på linket i mailen. Det skal du kun gøre denne ene gang.</>}</p>
        <label>Kode<input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" required /></label>
        {error && <p className="cf-error" role="alert">{error}</p>}
        <button className="cf-primary" disabled={busy}>{busy ? 'Et øjeblik…' : 'Fortsæt'}</button>
        <button type="button" className="cf-link" onClick={() => { setWaiting(false); setCode(''); setError(''); }}>Ret mailen, eller send igen</button>
      </form>
    );
  }

  const text = {
    login: ['Log ind', 'Log ind', 'Logger ind…'],
    opret: ['Opret bruger', 'Opret bruger', 'Opretter…'],
    glemt: ['Glemt adgangskode', 'Send kode', 'Sender…'],
  }[mode];
  return (
    <form className="cf-panel cf-narrow" onSubmit={submit}>
      <h2>{text[0]}</h2>
      {mode === 'glemt' && <p>Skriv din mail, så sender vi en kode, du kan bruge til at vælge en ny.</p>}
      <label>Mail<input type="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></label>
      {mode !== 'glemt' && <PasswordFelt key={mode} label="Adgangskode" value={password} onChange={setPassword} isNew={mode === 'opret'} />}
      <Robotfilter ref={robot} />
      {error && <p className="cf-error" role="alert">{error}</p>}
      <button className="cf-primary" disabled={busy}>{busy ? text[2] : text[1]}</button>
      <div className="cf-choices">
        {mode === 'login' && <button type="button" className="cf-link" onClick={() => go('glemt')}>Glemt adgangskode?</button>}
        {mode === 'login'
          ? <button type="button" className="cf-link" onClick={() => go('opret')}>Ny spiller? Opret bruger</button>
          : <button type="button" className="cf-link" onClick={() => go('login')}>Tilbage til log ind</button>}
      </div>
    </form>
  );
}

// Bruges både efter en nulstilling og når man selv vil skifte.
export function NyAdgangskode({ email, onDone, onCancel }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) setError(errorText(err)); else setDone(true);
    } catch (err) { setError(errorText(err)); }
    setBusy(false);
  };
  if (done) {
    return (
      <div className="cf-panel cf-narrow" role="status">
        <h2>Adgangskoden er gemt</h2>
        <p>Næste gang logger du ind med din mail og den nye adgangskode.</p>
        <button type="button" className="cf-primary" onClick={onDone}>Fortsæt til spillet</button>
      </div>
    );
  }
  return (
    <form className="cf-panel cf-narrow" onSubmit={save}>
      <h2>Vælg ny adgangskode</h2>
      <input type="email" name="email" value={email || ''} autoComplete="username" readOnly hidden />
      <PasswordFelt label="Ny adgangskode" value={password} onChange={setPassword} isNew />
      {error && <p className="cf-error" role="alert">{error}</p>}
      <button className="cf-primary" disabled={busy}>{busy ? 'Gemmer…' : 'Gem adgangskode'}</button>
      {onCancel && <button type="button" className="cf-link" onClick={onCancel}>Annuller</button>}
    </form>
  );
}

export function SkiftAdgangskode({ email, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} className="cf-dialog" aria-label="Skift adgangskode" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <NyAdgangskode email={email} onDone={onClose} onCancel={onClose} />
    </dialog>
  );
}
