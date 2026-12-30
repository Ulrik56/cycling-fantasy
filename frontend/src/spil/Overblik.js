import React, { useEffect, useState } from 'react';
import { supabase, run, errorText } from './supabase';
import { periodText, dateText } from './resultater';
import { visteLoeb, idag } from './loeb';
import { CITATER, dagensNummer } from '../citater';
import Flag from '../Flag';

function Citat() {
  const [n, setN] = useState(dagensNummer);
  const { quote, author } = CITATER[n];
  return (
    <figure className="cf-quote">
      <blockquote>“{quote}”</blockquote>
      <figcaption>{author}</figcaption>
      <button type="button" className="cf-link" onClick={() => setN((n + 1) % CITATER.length)}>Et citat til</button>
    </figure>
  );
}

function Loeb({ race, today, mine, onOpen }) {
  const now = race.days.find((d) => d.day === today);
  const next = now || race.days.find((d) => d.day > today) || race.days[0];
  return (
    <li className="cf-event" data-today={now ? true : undefined}>
      {race.country ? <Flag nation={race.country} /> : <span />}
      <div>
        <div className="cf-event-top">
          <a href={race.url} target="_blank" rel="noreferrer">{race.name}</a>
          <span>{periodText(race.from, race.to)}</span>
        </div>
        {(now || next.tv.length > 0) && (
          <p>{now && <strong>I dag{now.stage && `: ${now.stage}`}</strong>}{now && next.tv.length > 0 && ' · '}{next.tv.length > 0 && <>TV: {next.tv.join(', ')}</>}</p>
        )}
        {race.count > 0 && (
          <div className="cf-danes">
            <Flag nation="DEN" />
            {race.danes.length === 0 ? <span>{race.count === 1 ? '1 dansker' : `${race.count} danskere`} til start</span> : (
              <ul>
                {race.danes.map((d) => (
                  <li key={d.name}>
                    {d.id ? <button type="button" className="cf-link" onClick={() => onOpen(d.id)}>{d.name}</button> : d.name}
                    {mine.has(d.id) && <span className="cf-mine">Dit hold</span>}
                  </li>
                ))}
                {race.count > race.danes.length && <li>+ {race.count - race.danes.length}</li>}
              </ul>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export default function Overblik({ riders, myPicks, onOpen }) {
  const [content, setContent] = useState(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  useEffect(() => {
    let open = true;
    run(supabase.from('site_content').select('key,data'))
      .then((rows) => open && setContent(Object.fromEntries(rows.map((r) => [r.key, r.data]))))
      .catch((e) => open && setError(errorText(e)));
    return () => { open = false; };
  }, []);
  const today = idag();
  const picked = new Set(myPicks);
  const mine = new Set(riders.filter((r) => picked.has(r.id)).map((r) => r.cyclist_id));
  const { shown, more } = visteLoeb(content?.loeb || [], today, all);

  return (
    <div className="cf-overview">
      <section aria-labelledby="loeb-titel">
        <h2 id="loeb-titel">Kommende løb</h2>
        {error && <p className="cf-error" role="alert">{error}</p>}
        {!content && !error && <p className="cf-muted">Henter…</p>}
        {content && !shown.length && <p>Der er ingen kommende løb lige nu.</p>}
        <ul className="cf-events">{shown.map((r) => <Loeb key={`${r.url} ${r.name}`} race={r} today={today} mine={mine} onOpen={onOpen} />)}</ul>
        {(more > 0 || all) && <button type="button" className="cf-link" onClick={() => setAll(!all)}>{all ? 'Vis færre' : `Vis ${more} løb mere`}</button>}
        <p className="cf-muted"><small>Løb, TV og danskere til start er fra <a href="https://cykelkalenderen.dk" target="_blank" rel="noreferrer">cykelkalenderen.dk</a>. Land er fra UCI.</small></p>
      </section>
      <div>
        <Citat />
        {content?.podcasts?.length > 0 && (
          <section aria-labelledby="pod-titel">
            <h2 id="pod-titel">Nyeste podcasts</h2>
            <ul className="cf-pods">
              {[...content.podcasts].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
                <li key={p.name}><a href={p.url} target="_blank" rel="noreferrer">
                  <small>{p.name} · {dateText(p.date.slice(0, 10))}</small>{p.title}<span>Hør på Spotify</span>
                </a></li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
