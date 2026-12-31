import React, { useCallback, useEffect, useState } from 'react';
import { SEASON } from './config';
import { supabase, run, fetchAllRiders, fetchAllPicks, fetchAllTransfers, errorText, openedAsRecovery } from './supabase';
import Login, { NyAdgangskode, SkiftAdgangskode } from './Login';
import Holdbygger from './Holdbygger';
import MitHold from './MitHold';
import Hold from './Hold';
import Overblik from './Overblik';
import Stilling from './Stilling';
import Ligaer from './Ligaer';
import Transfer from './Transfer';
import { takeInvite, saveInvite } from './invitation';
import Regler, { OffentligeRegler } from './Regler';
import Admin from './Admin';
import Ryttere from './Ryttere';
import Profil from './Profil';
import MeldFejl from './MeldFejl';

const formatDeadline = (iso) => new Date(iso).toLocaleString('da-DK', {
  weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Copenhagen',
});

function Tilmeld({ onDone }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await run(supabase.rpc('join_game', { p_name: name }));
      await onDone();
    } catch (err) { setError(errorText(err)); setBusy(false); }
  };
  return (
    <form className="cf-panel cf-narrow" onSubmit={submit}>
      <h2>Kom med i spillet</h2>
      <label>Dit navn<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" minLength={2} maxLength={40} required /></label>
      <p>Navnet vises for de andre deltagere.</p>
      {error && <p className="cf-error" role="alert">{error}</p>}
      <button className="cf-primary" disabled={busy}>{busy ? 'Et øjeblik…' : 'Vær med'}</button>
    </form>
  );
}

// Den åbne profil står i adressen, så tilbageknappen lukker den, og siden kan deles.
const readHash = () => Number(/^#rytter-(\d+)$/.exec(window.location.hash)?.[1]) || null;
const openProfile = (id) => { window.location.hash = `rytter-${id}`; };
const closeProfile = () => {
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};
function useProfile() {
  const [id, setId] = useState(readHash);
  useEffect(() => {
    const update = () => setId(readHash());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return id;
}

export default function Spil() {
  const profile = useProfile();
  const [session, setSession] = useState(undefined); // undefined = ved ikke endnu
  const [newPassword, setNewPassword] = useState(openedAsRecovery ? 'nulstil' : null); // null, 'nulstil' eller 'skift'
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [chosenTab, setTab] = useState(null); // null = ikke valgt endnu
  const [invite, setInviteState] = useState(takeInvite); // koden til en liga, man er inviteret til
  const setInvite = useCallback((code) => { saveInvite(code); setInviteState(code); setTab('ligaer'); }, []);
  const [report, setReport] = useState(null); // null = lukket, ellers navnet på rytteren ('' = ingen)
  const [showRules, setShowRules] = useState(false); // kun før login
  const [, tick] = useState(0);
  const userId = session?.user?.id;

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setNewPassword('nulstil');
      if (event === 'SIGNED_OUT') setNewPassword(null);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Et invitationslink kan også åbnes, mens siden allerede er åben.
  useEffect(() => {
    const update = () => { const code = takeInvite(); if (code) setInvite(code); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [setInvite]);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const me = await run(supabase.from('profiles').select('*').eq('user_id', userId).maybeSingle());
      if (!me) { setData({ me: null }); return; }
      const [season, riders, teams, profiles, picks, leagues, leagueMembers, windows, transfers, reports, status] = await Promise.all([
        run(supabase.from('seasons').select('*').eq('year', SEASON).single()),
        fetchAllRiders(SEASON),
        run(supabase.from('teams').select('*').eq('season', SEASON).order('name')),
        run(supabase.from('profiles').select('user_id,display_name')),
        fetchAllPicks(),
        run(supabase.from('leagues').select('id,name,code,owner').eq('season', SEASON).order('name')),
        run(supabase.from('league_members').select('league_id,user_id')),
        run(supabase.from('transfer_windows').select('id,name,opens_at,closes_at').eq('season', SEASON).order('opens_at')),
        fetchAllTransfers(),
        me.is_admin ? run(supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(500)) : [],
        // Må ikke spærre for siden, hvis den fejler.
        me.is_admin ? run(supabase.rpc('admin_status')).catch(() => null) : null,
      ]);
      const started = Date.now() >= new Date(season.deadline).getTime();
      const points = started ? await run(supabase.rpc('get_rider_points', { p_season: SEASON })).then((d) => d.riders).catch(() => null) : null;
      setData({ me, season, riders, teams, profiles, picks, leagues, leagueMembers, windows, transfers, reports, status, points });
      setError('');
    } catch (e) { setError(errorText(e)); }
  }, [userId]);

  useEffect(() => { setData(null); setTab(null); load(); }, [load]);

  // Lås skærmen, når deadline passerer, mens siden er åben
  const deadline = data?.season?.deadline;
  useEffect(() => {
    if (!deadline) return undefined;
    const t = setInterval(() => tick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, [deadline]);
  const locked = deadline ? Date.now() >= new Date(deadline).getTime() : false;
  useEffect(() => { if (locked) load(); }, [locked, load]);

  let body;
  if (session === undefined) body = <p className="cf-wait">Henter…</p>;
  else if (!session && showRules) body = <OffentligeRegler onBack={() => { setShowRules(false); window.scrollTo(0, 0); }} />;
  else if (!session) body = <>{invite && <p className="cf-invited">Du er inviteret til en privat liga. Log ind, eller opret dig, så kommer du med.</p>}<Login /><p className="cf-narrow"><button type="button" className="cf-link cf-back" onClick={() => setShowRules(true)}>Læs reglerne for spillet</button></p></>;
  else if (newPassword === 'nulstil') body = <NyAdgangskode email={session.user.email} onDone={() => setNewPassword(null)} />;
  else if (error && !data) body = <div className="cf-panel cf-narrow"><p className="cf-error" role="alert">{error}</p><button className="cf-primary" onClick={load}>Prøv igen</button></div>;
  else if (!data) body = <p className="cf-wait">Henter…</p>;
  else if (!data.me) body = <Tilmeld onDone={load} />;
  else {
    const myTeam = data.teams.find((t) => t.user_id === userId);
    const myPicks = data.picks.filter((p) => p.team_id === myTeam?.id).map((p) => p.rider_id);
    const openReports = data.reports.filter((r) => !r.resolved_at).length + (data.status || []).filter((x) => x.problem).length;
    // Efter deadline viser stillingen alle hold, så listen over deltagere er overflødig.
    const tabs = locked
      ? [['overblik', 'Overblik'], ['stilling', 'Stilling'], ['mit', 'Mit hold'], ['transfer', 'Transfer'], ['ligaer', 'Ligaer'], ['ryttere', 'Ryttere'], ['regler', 'Regler']]
      : [['overblik', 'Overblik'], ['regler', 'Regler'], ['mit', 'Mit hold'], ['ryttere', 'Ryttere'], ['stilling', 'Stilling'], ['ligaer', 'Ligaer'], ['transfer', 'Transfer'], ['hold', `Deltagere (${data.teams.length})`]];
    if (data.me.is_admin) tabs.push(['admin', openReports ? `Admin (${openReports})` : 'Admin']);
    const tab = tabs.some(([id]) => id === chosenTab) ? chosenTab : invite ? 'ligaer' : tabs[0][0];
    body = (
      <>
        <p className="cf-deadline">{locked ? 'Holdene er låst' : <>Deadline <strong>{formatDeadline(deadline)}</strong></>}</p>
        <div className="cf-tabs">
          {tabs.map(([id, label]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        {error && <p className="cf-error" role="alert">{error}</p>}
        {/* Holdbyggeren bliver i siden, så valg ikke forsvinder ved faneskift */}
        <div hidden={tab !== 'mit'}>
          {locked ? <MitHold data={data} team={myTeam} onOpen={openProfile} /> : <Holdbygger season={data.season} riders={data.riders}
            team={myTeam} picks={myPicks} userId={userId} onSaved={load} onOpen={openProfile} />}
        </div>
        {tab === 'overblik' && <Overblik riders={data.riders} myPicks={myPicks} onOpen={openProfile} />}
        {tab === 'ryttere' && <Ryttere riders={data.riders} points={data.points} onOpen={openProfile} />}
        {tab === 'stilling' && <div className="cf-col"><Stilling {...data} locked={locked} userId={userId} onOpen={openProfile} /></div>}
        {tab === 'transfer' && <Transfer data={data} team={myTeam} picks={myPicks} locked={locked} onOpen={openProfile} onChange={load} />}
        {tab === 'ligaer' && <div className="cf-col"><Ligaer data={data} locked={locked} userId={userId} invite={invite} onInvite={setInvite} onOpen={openProfile} onChange={load} /></div>}
        {tab === 'regler' && <Regler season={data.season} windows={data.windows} locked={locked} onBuild={() => { setTab('mit'); window.scrollTo(0, 0); }} />}
        {tab === 'hold' && <div className="cf-col"><Hold teams={data.teams} profiles={data.profiles} /></div>}
        {tab === 'admin' && data.me.is_admin && <div className="cf-col"><Admin season={data.season} windows={data.windows} riderCount={data.riders.length} reports={data.reports} status={data.status} profiles={data.profiles} onChange={load} /></div>}
        {profile && <Profil key={profile} id={profile} started={locked} rider={data.riders.find((r) => r.cyclist_id === profile)} onClose={closeProfile} onReport={setReport} />}
        {newPassword === 'skift' && <SkiftAdgangskode email={session.user.email} onClose={() => setNewPassword(null)} />}
        {report !== null && <MeldFejl rider={report} onClose={() => setReport(null)} />}
      </>
    );
  }

  return (
    <main className="cf">
      <header>
        <h1>Cykelmanager</h1>
        {session && (
          <div>
            {data?.me && <button className="cf-link" onClick={() => setReport('')}>Meld en fejl</button>}
            {data?.me && <button className="cf-link" onClick={() => setNewPassword('skift')}>Skift adgangskode</button>}
            <button className="cf-link" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Log ud</button>
          </div>
        )}
      </header>
      {body}
    </main>
  );
}
