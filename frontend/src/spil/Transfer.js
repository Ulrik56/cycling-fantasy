import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SEASON, nu } from './config';
import { supabase, run, errorText } from './supabase';
import { RytterKnap, num } from './Rytter';
import { Filtre, useFiltre } from './Filtre';
import { MAX, handel, withValues, saleOf, grouped } from './handel';

const TZ = { timeZone: 'Europe/Copenhagen' };
const date = (iso, o) => new Date(iso).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', ...o, ...TZ });
const moment = (iso) => new Date(iso).toLocaleString('da-DK', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', ...TZ });
const lastDay = (iso) => new Date(new Date(iso).getTime() - 60000).toISOString(); // lukker ved midnat = sidste dag er dagen før

function Regler() {
  return (
    <details className="cf-rules">
      <summary>Sådan virker det</summary>
      <ul>
        <li>I hvert vindue kan du sælge op til {MAX} ryttere og købe op til {MAX}, på én gang eller lidt efter lidt. Ubrugte skift kan ikke gemmes.</li>
        <li>En rytters værdi er hans pris plus de point, han har kørt ind i {SEASON}. Den opdateres hver aften.</li>
        <li>Når du sælger, får du 95 % af værdien. De sidste 5 % er gebyr.</li>
        <li>En solgt rytter tager sine point med sig. En ny rytter tager alle sine point fra {SEASON} med til dit hold.</li>
        <li>Du skal altid have fuldt hold efter et skift. Point til overs kan du bruge senere.</li>
        <li>Et skift er bindende, og alle kan se det med det samme.</li>
      </ul>
    </details>
  );
}

function Historik({ transfers, teams, byId, windows, onOpen }) {
  const team = new Map(teams.map((t) => [t.id, t.name]));
  const list = grouped(transfers);
  if (!list.length) return null;
  const names = (rows) => rows.map((t, i) => {
    const r = byId.get(t.rider_id);
    return <React.Fragment key={t.id}>{i > 0 && ', '}<button type="button" className="cf-link" disabled={!r?.cyclist_id} onClick={() => onOpen(r.cyclist_id)}>{r?.name || 'Ukendt'}</button> <small>{num(Number(t.value))}</small></React.Fragment>;
  });
  return (
    <section>
      <h3>Seneste skift</h3>
      <ul className="cf-moves">
        {list.slice(0, 50).map((g) => (
          <li key={g.key}>
            <strong>{team.get(g.team_id) || 'Slettet hold'}</strong> <span className="cf-muted">{date(g.at, { month: 'short' })} · {windows.find((w) => w.id === (g.ud[0] || g.ind[0]).window_id)?.name}</span>
            {g.ud.length > 0 && <p><b className="cf-out">Ud</b>{names(g.ud)}</p>}
            {g.ind.length > 0 && <p><b className="cf-in">Ind</b>{names(g.ind)}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Bekraeft({ out, bought, sum, onClose, onDone, cash }) {
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { const el = dialog.current; el.showModal(); return () => el.close(); }, []);
  const go = async () => {
    setBusy(true); setError('');
    try {
      await run(supabase.rpc('make_transfer', { p_season: SEASON, p_out: out.map((r) => r.id), p_in: bought.map((r) => r.id), p_cash: sum.left }));
      await onDone(true);
    } catch (e) {
      setError(errorText(e)); setBusy(false);
      onDone(false); // hent de nyeste værdier
    }
  };
  return (
    <dialog ref={dialog} className="cf-dialog" aria-labelledby="skift-titel" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
      <h2 id="skift-titel">Er du sikker?</h2>
      <dl className="cf-sum">
        {out.map((r) => <div key={r.id}><dt><b className="cf-out">Ud</b>{r.name}</dt><dd>+{num(saleOf(r.value))}</dd></div>)}
        {bought.map((r) => <div key={r.id}><dt><b className="cf-in">Ind</b>{r.name}</dt><dd>−{num(r.value)}</dd></div>)}
        <div className="cf-total"><dt>Point tilbage bagefter</dt><dd>{num(sum.left)}</dd></div>
      </dl>
      <p>Dit hold går fra {num(cash.before)} til {num(cash.after)} point i stillingen.</p>
      <p>Skiftet er bindende, og alle kan se det med det samme.</p>
      {error && <p className="cf-error" role="alert">{error}</p>}
      <div className="cf-actions">
        <button type="button" className="cf-secondary" disabled={busy} onClick={onClose}>{error ? 'Luk' : 'Fortryd'}</button>
        {!error && <button type="button" className="cf-primary" disabled={busy} onClick={go}>{busy ? 'Skifter…' : 'Gennemfør skiftet'}</button>}
      </div>
    </dialog>
  );
}

function Vaerdi({ rider, amount }) {
  return <span className="cf-value"><strong>{num(amount)}</strong><small>{num(rider.pts)} i {SEASON}</small></span>;
}

function Marked({ riders, picks, status, season, onOpen, onTraded, onRefresh }) {
  const [out, setOut] = useState(() => new Set());
  const [bought, setBought] = useState(() => new Set());
  const [side, setSide] = useState('ud');
  const [open, setOpen] = useState(false);
  const [byPoints, setByPoints] = useState(false);
  const [affordable, setAffordable] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState('');
  const owned = useMemo(() => new Set(picks), [picks]);
  const mine = riders.filter((r) => owned.has(r.id));
  const market = useMemo(() => {
    const list = riders.filter((r) => !owned.has(r.id));
    return byPoints ? list.sort((a, b) => b.pts - a.pts || b.value - a.value) : list;
  }, [riders, owned, byPoints]);
  const filtre = useFiltre(market);
  const outList = mine.filter((r) => out.has(r.id));
  const inList = riders.filter((r) => bought.has(r.id));
  const sum = handel({ status, teamSize: season.team_size, now: picks.length, out: outList, bought: inList });
  const sellLeft = MAX - status.sold; const buyLeft = MAX - status.bought;
  const toggle = (set) => (id) => { setDone(''); set((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; }); };
  const toggleOut = toggle(setOut); const toggleIn = toggle(setBought);
  const score = mine.reduce((n, r) => n + r.pts, 0);
  const after = score - outList.reduce((n, r) => n + r.pts, 0) + inList.reduce((n, r) => n + r.pts, 0);
  const visible = filtre.visible.filter((r) => !affordable || bought.has(r.id) || r.value <= sum.left);

  const finished = async (ok) => {
    if (!ok) { onRefresh(); return; }
    await onTraded();
    setConfirm(false); setOut(new Set()); setBought(new Set()); setSide('ud'); setOpen(false);
    setDone('Skiftet er gennemført.');
  };
  const row = ({ r, on, blocked, amount, onClick, verb }) => (
    <li key={r.id} className="cf-row" data-on={on || undefined} data-blocked={blocked || undefined}>
      <RytterKnap rider={r} onOpen={onOpen} />
      <button type="button" className="cf-pick" aria-pressed={on} aria-label={`${verb} ${r.name}, ${num(amount)} point`} disabled={blocked} onClick={onClick}>
        <Vaerdi rider={r} amount={amount} />
        <span className="cf-mark" aria-hidden="true">{on ? '✓' : verb === 'Sælg' ? '−' : '+'}</span>
      </button>
    </li>
  );

  return (
    <div className="cf-build">
      <div>
        <div className="cf-sides" role="group" aria-label="Sælg eller køb">
          <button type="button" aria-pressed={side === 'ud'} onClick={() => setSide('ud')}>Sælg ({out.size})</button>
          <button type="button" aria-pressed={side === 'ind'} onClick={() => setSide('ind')}>Køb ({bought.size})</button>
        </div>
        {side === 'ud' ? (
          <>
            <p className="cf-muted">Beløbet er det, du får, når de 5 % er trukket fra.</p>
            <ul className="cf-list">
              {mine.map((r) => row({ r, on: out.has(r.id), blocked: !out.has(r.id) && out.size >= sellLeft, amount: saleOf(r.value), onClick: () => toggleOut(r.id), verb: 'Sælg' }))}
            </ul>
          </>
        ) : (
          <>
            <Filtre filtre={filtre}>
              <button type="button" aria-pressed={affordable} onClick={() => setAffordable(!affordable)}>Har råd til</button>
              <button type="button" aria-pressed={byPoints} onClick={() => setByPoints(!byPoints)}>Flest point i {SEASON}</button>
            </Filtre>
            <ul className="cf-list">
              {visible.map((r) => row({ r, on: bought.has(r.id), blocked: !bought.has(r.id) && bought.size >= buyLeft, amount: r.value, onClick: () => toggleIn(r.id), verb: 'Køb' }))}
            </ul>
            {!visible.length && <p className="cf-wait">Ingen ryttere passer til dit valg.</p>}
          </>
        )}
      </div>

      <aside className="cf-side" aria-label="Dit skift" data-open={open || undefined}>
        <div className="cf-side-team" id="dit-skift">
          <dl className="cf-sum">
            <div><dt>Din saldo</dt><dd>{num(Number(status.cash))}</dd></div>
            {outList.map((r) => <div key={r.id}><dt><b className="cf-out">Ud</b>{r.name}</dt><dd>+{num(saleOf(r.value))}</dd><button type="button" className="cf-remove" aria-label={`Behold ${r.name}`} onClick={() => toggleOut(r.id)}>✕</button></div>)}
            {inList.map((r) => <div key={r.id}><dt><b className="cf-in">Ind</b>{r.name}</dt><dd>−{num(r.value)}</dd><button type="button" className="cf-remove" aria-label={`Køb ikke ${r.name}`} onClick={() => toggleIn(r.id)}>✕</button></div>)}
          </dl>
          {sum.fee > 0 && <p className="cf-muted">Gebyr ved salg: {num(sum.fee)}</p>}
          <p className="cf-muted">Du kan sælge {sellLeft} og købe {buyLeft} i dette vindue.</p>
        </div>
        {done ? <p className="cf-ok" role="status">{done}</p> : <p className={sum.left < 0 ? 'cf-error' : 'cf-muted'} role="status">{!sellLeft && !buyLeft ? 'Du har brugt alle dine skift i dette vindue.' : sum.problem || 'Klar til at skifte.'}</p>}
        <div className="cf-barrow">
          <div><strong className={sum.left < 0 ? 'cf-error' : undefined}>{num(sum.left)}</strong><small>point tilbage</small></div>
          <div><strong>{sum.size}/{season.team_size}</strong><small>ryttere</small></div>
          <button type="button" className="cf-secondary cf-toggle" aria-expanded={open} aria-controls="dit-skift" onClick={() => setOpen(!open)}>{open ? 'Skjul' : 'Se skift'}</button>
          <button type="button" className="cf-primary" disabled={Boolean(sum.problem)} onClick={() => setConfirm(true)}>Skift</button>
        </div>
      </aside>
      {confirm && <Bekraeft out={outList} bought={inList} sum={sum} cash={{ before: score, after }} onClose={() => setConfirm(false)} onDone={finished} />}
    </div>
  );
}

export default function Transfer({ data, team, picks, locked, onOpen, onChange }) {
  const [state, setState] = useState(null); // { status, points }
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const [status, points] = await Promise.all([
        run(supabase.rpc('transfer_status', { p_season: SEASON })), run(supabase.rpc('get_rider_points', { p_season: SEASON }))]);
      setState({ status, points: points.riders });
    } catch (e) { setError(errorText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const riders = useMemo(() => (state ? withValues(data.riders, state.points) : []), [data.riders, state]);
  const byId = useMemo(() => new Map(data.riders.map((r) => [r.id, r])), [data.riders]);
  const now = nu().getTime();
  const active = locked && state && data.windows.find((w) => w.id === state.status.open);

  if (error && !state) return <div className="cf-panel"><p className="cf-error" role="alert">{error}</p><button type="button" className="cf-primary" onClick={load}>Prøv igen</button></div>;
  if (!state) return <p className="cf-wait">Henter…</p>;
  return (
    <>
      <h2>{active ? `Transfervinduet er åbent: ${active.name}` : 'Transfervinduer'}</h2>
      {active ? <p>Lukker {moment(active.closes_at)}.</p> : (
        <>
          <p>De sidste 7 dage før hver grand tour kan du bytte op til {MAX} ryttere.</p>
          <ul className="cf-list cf-windows">
            {data.windows.map((w) => (
              <li key={w.id} className="cf-team">
                <span className="cf-name">{w.name}<small>{date(w.opens_at)} til og med {date(lastDay(w.closes_at))}</small></span>
                <span className="cf-muted">{new Date(w.closes_at) <= now ? 'Slut' : 'Kommer'}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <Regler />
      {active && !team && <div className="cf-panel"><p>Du har ikke et hold i denne sæson.</p></div>}
      {active && team && <Marked riders={riders} picks={picks} status={state.status} season={data.season} onOpen={onOpen} onRefresh={load}
        onTraded={async () => { await onChange(); await load(); }} />}
      <Historik transfers={data.transfers} teams={data.teams} byId={byId} windows={data.windows} onOpen={onOpen} />
    </>
  );
}
