import React, { useCallback, useEffect, useState } from 'react';
import { SEASON } from './config';
import { supabase, run, errorText } from './supabase';
import { inviteLink, showCode } from './invitation';
import Stilling from './Stilling';

// Kører et kald og husker, om det er i gang, og hvad der gik galt.
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = useCallback(async (fn) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  }, []);
  return { busy, error, act };
}
const Fejl = ({ text }) => (text ? <p className="cf-error" role="alert">{text}</p> : null);

// Man ser altid, hvilken liga det er, før man siger ja.
function Invitation({ code, onDone }) {
  const [league, setLeague] = useState(null);
  const { busy, error, act } = useAction();
  useEffect(() => { act(async () => setLeague(await run(supabase.rpc('league_by_code', { p_code: code })))); }, [code, act]);
  const join = () => act(async () => onDone(await run(supabase.rpc('join_league', { p_code: code }))));
  return (
    <div className="cf-panel cf-invite">
      {league && (
        <>
          <h2>{league.member ? `Du er allerede med i ${league.name}` : `Du er inviteret til ${league.name}`}</h2>
          <p>{league.owner && `Oprettet af ${league.owner}. `}{league.members === 1 ? '1 deltager' : `${league.members} deltagere`} indtil nu.</p>
        </>
      )}
      <Fejl text={error} />
      {!league && !error && <p>Finder ligaen…</p>}
      <div className="cf-actions">
        <button type="button" className="cf-secondary" onClick={() => onDone(league?.member ? league.id : null)}>{league && !league.member ? 'Nej tak' : league ? 'Se ligaen' : 'Luk'}</button>
        {league && !league.member && <button type="button" className="cf-primary" disabled={busy} onClick={join}>Vær med</button>}
      </div>
    </div>
  );
}

function Inviter({ league }) {
  const [note, setNote] = useState('');
  const link = inviteLink(league.code);
  const share = async () => {
    const text = `Vær med i min liga "${league.name}" på Cykelmanager. Koden er ${showCode(league.code)}.`;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Cykelmanager', text, url: link }); return; }
      await navigator.clipboard.writeText(`${text}\n${link}`);
      setNote('Invitationen er kopieret. Sæt den ind i en besked.');
    } catch (e) {
      if (e?.name !== 'AbortError') setNote(`Kopiér linket her: ${link}`);
    }
  };
  return (
    <div className="cf-panel cf-code">
      <div><small>Ligaens kode</small><strong>{showCode(league.code)}</strong></div>
      <button type="button" className="cf-primary" onClick={share}>Inviter</button>
      {note && <p role="status">{note}</p>}
    </div>
  );
}

function Liga({ league, members, data, locked, userId, onOpen, onBack, onChange }) {
  const { busy, error, act } = useAction();
  const [ask, setAsk] = useState(null); // 'liga' eller den spiller, der skal fjernes
  const mine = league.owner === userId;
  const ids = new Set(members.map((m) => m.user_id));
  const teams = data.teams.filter((t) => ids.has(t.user_id));
  const people = data.profiles.filter((p) => ids.has(p.user_id)).map((p) => ({ ...p, team: teams.find((t) => t.user_id === p.user_id) }))
    .sort((a, b) => a.display_name.localeCompare(b.display_name, 'da'));
  const end = () => act(async () => {
    await run(supabase.rpc(mine ? 'delete_league' : 'leave_league', { p_league: league.id }));
    onBack(); await onChange();
  });
  const remove = (user) => act(async () => {
    await run(supabase.rpc('remove_from_league', { p_league: league.id, p_user: user }));
    setAsk(null); await onChange();
  });
  return (
    <>
      <button type="button" className="cf-link cf-back" onClick={onBack}>Alle mine ligaer</button>
      <h2>{league.name}</h2>
      <Inviter league={league} />
      {locked && <Stilling {...data} teams={teams} locked userId={userId} onOpen={onOpen} />}
      <h3>{people.length === 1 ? '1 deltager' : `${people.length} deltagere`}</h3>
      {!locked && <p className="cf-muted">Efter deadline vises ligaens stilling her.</p>}
      <ul className="cf-list">
        {people.map((p) => (
          <li key={p.user_id} className="cf-team">
            <span className="cf-name">{p.display_name}{p.user_id === league.owner && ' (opretter)'}<small>{p.team ? p.team.name : 'Intet hold endnu'}</small></span>
            {!locked && p.team && <span className={p.team.is_complete ? 'cf-ok' : 'cf-muted'}>{p.team.is_complete ? 'Klar' : 'Kladde'}</span>}
            {mine && p.user_id !== userId && (ask === p.user_id
              ? <span className="cf-ask"><button type="button" className="cf-link" onClick={() => setAsk(null)}>Fortryd</button><button type="button" className="cf-danger" disabled={busy} onClick={() => remove(p.user_id)}>Fjern</button></span>
              : <button type="button" className="cf-link" aria-label={`Fjern ${p.display_name}`} onClick={() => setAsk(p.user_id)}>Fjern</button>)}
          </li>
        ))}
      </ul>
      {ask && ask !== 'liga' && <p className="cf-muted">Når du fjerner en spiller, får ligaen en ny kode, og den gamle holder op med at virke.</p>}
      <Fejl text={error} />
      <div className="cf-leave">
        {ask === 'liga' ? (
          <>
            <p>{mine ? 'Ligaen forsvinder for alle. Holdene er stadig med i den fælles stilling.' : 'Du kan komme med igen, hvis du får koden.'}</p>
            <button type="button" className="cf-link" onClick={() => setAsk(null)}>Fortryd</button>
            <button type="button" className="cf-danger" disabled={busy} onClick={end}>{mine ? 'Slet ligaen' : 'Forlad ligaen'}</button>
          </>
        ) : <button type="button" className="cf-link" onClick={() => setAsk('liga')}>{mine ? 'Slet ligaen' : 'Forlad ligaen'}</button>}
      </div>
    </>
  );
}

export default function Ligaer({ data, locked, userId, invite, onInvite, onOpen, onChange }) {
  const [open, setOpen] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const { busy, error, act } = useAction();
  const league = data.leagues.find((l) => l.id === open);
  const membersOf = (id) => data.leagueMembers.filter((m) => m.league_id === id);

  if (invite) {
    return <Invitation key={invite} code={invite} onDone={async (id) => { if (id) await onChange(); onInvite(null); setOpen(id); }} />;
  }
  if (league) {
    return <Liga key={league.id} league={league} members={membersOf(league.id)} data={data} locked={locked} userId={userId}
      onOpen={onOpen} onBack={() => setOpen(null)} onChange={onChange} />;
  }
  const create = (e) => {
    e.preventDefault();
    act(async () => {
      const id = await run(supabase.rpc('create_league', { p_season: SEASON, p_name: name }));
      await onChange(); setName(''); setOpen(id);
    });
  };
  return (
    <>
      <h2>Mine ligaer</h2>
      <p>En privat liga har sin egen stilling for dem, du inviterer. I er alle stadig med i den fælles stilling med det samme hold.</p>
      {data.leagues.length > 0 && (
        <ul className="cf-list cf-leagues">
          {data.leagues.map((l) => {
            const n = membersOf(l.id).length;
            return <li key={l.id}><button type="button" onClick={() => setOpen(l.id)}><span className="cf-name">{l.name}<small>{n === 1 ? '1 deltager' : `${n} deltagere`}</small></span><span>Åbn</span></button></li>;
          })}
        </ul>
      )}
      <div className="cf-two">
        <form className="cf-panel" onSubmit={(e) => { e.preventDefault(); onInvite(code); setCode(''); }}>
          <h3>Har du en kode?</h3>
          <label>Kode<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABCD-EFGH" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={12} required /></label>
          <button className="cf-primary">Find ligaen</button>
        </form>
        <form className="cf-panel" onSubmit={create}>
          <h3>Opret en liga</h3>
          <label>Ligaens navn<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Fx Kontoret" minLength={2} maxLength={40} required /></label>
          <Fejl text={error} />
          <button className="cf-primary" disabled={busy}>{busy ? 'Opretter…' : 'Opret liga'}</button>
        </form>
      </div>
    </>
  );
}
