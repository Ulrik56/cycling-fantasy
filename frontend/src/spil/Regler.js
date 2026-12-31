import React from 'react';
import { num } from './Rytter';
import { MAX } from './handel';

const TZ = { timeZone: 'Europe/Copenhagen' };
const day = (iso) => new Date(iso).toLocaleDateString('da-DK', { day: 'numeric', month: 'long', ...TZ });
const moment = (iso) => new Date(iso).toLocaleString('da-DK', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', ...TZ });
const lastDay = (iso) => new Date(new Date(iso).getTime() - 60000).toISOString(); // lukker ved midnat = sidste dag er dagen før

// Tallene kommer fra sæsonen, så siden passer, når reglerne ændres under Admin.
export default function Regler({ season, windows, locked, onBuild }) {
  const { year, budget, team_size: size, deadline } = season;
  return (
    <article className="cf-rulebook">
      <h2>Regler</h2>
      <p className="cf-lead">Sæt et hold på {size} cykelryttere. Holdet får de UCI-point, rytterne kører ind i {year}. Flest point vinder.</p>
      {!locked && <button type="button" className="cf-primary" onClick={onBuild}>Sæt dit hold</button>}

      <h3>Dit hold</h3>
      <ul>
        <li>Du har {num(budget)} point at købe for og skal vælge {size} ryttere.</li>
        <li>En rytter koster de UCI-point, han kørte ind i {year - 1}, minus strafpoint. Alle koster mindst 100.</li>
        <li>Du kan have ét hold. Flere spillere kan godt vælge den samme rytter.</li>
        <li>Der er ingen grænse for, hvor mange ryttere du tager fra samme cykelhold eller land.</li>
        <li>Point, du ikke bruger, tæller ikke med i stillingen. Du kan bruge dem i transfervinduerne.</li>
      </ul>

      <h3>Deadline</h3>
      <ul>
        <li>Holdet skal være gemt senest {moment(deadline)}. Indtil da kan du ændre det, så tit du vil.</li>
        <li>Efter deadline er holdene låst, og alle kan se hinandens ryttere. Før deadline kan de andre kun se dit navn og dit holdnavn.</li>
        <li>Mangler du ryttere ved deadline, er du stadig med, men med færre til at køre point ind. Mangler du flere end {MAX}, kan du heller ikke bytte i transfervinduerne.</li>
        <li>Du kan ikke oprette et hold efter deadline.</li>
      </ul>

      <h3>Point</h3>
      <ul>
        <li>Alle UCI-point på landevej for herrer tæller fra 1. januar til 31. december {year}, også dem fra før deadline.</li>
        <li>Får en rytter strafpoint af UCI, bliver de trukket fra.</li>
        <li>Pointene hentes fra UCI hver aften. Retter UCI et resultat inden for 14 dage efter løbet, retter stillingen sig også.</li>
        <li>Hold med lige mange point deler placeringen.</li>
      </ul>

      <h3>Transfervinduer</h3>
      <p>Du kan bytte ryttere i den sidste uge før hver grand tour:</p>
      <ul>
        {windows.map((w) => <li key={w.id}><strong>{w.name}:</strong> {day(w.opens_at)} til og med {day(lastDay(w.closes_at))}</li>)}
      </ul>
      <ul>
        <li>I hvert vindue kan du sælge op til {MAX} ryttere og købe op til {MAX}. Ubrugte skift kan ikke gemmes.</li>
        <li>En rytters værdi er hans pris plus de point, han har kørt ind i {year}.</li>
        <li>Du køber til fuld værdi. Når du sælger, får du 95 %. De sidste 5 % er gebyr.</li>
        <li>En solgt rytter tager alle sine point med sig. En ny rytter tager alle sine point fra {year} med til dig.</li>
        <li>Du skal have {size} ryttere efter hvert skift.</li>
        <li>Et skift er bindende, og alle kan se det med det samme.</li>
      </ul>
      <div className="cf-panel">
        <h3>Eksempel</h3>
        <p>En rytter kostede 800 og har kørt 200 point ind i {year}. Han er nu 1.000 værd. Sælger du ham, får du 950 at købe for, og dit hold mister hans 200 point i stillingen.</p>
      </div>

      <h3>Skader og stop</h3>
      <p>Bliver en rytter skadet eller stopper han, bliver han på dit hold med de point, han har. Du kan sælge ham i næste transfervindue.</p>

      <h3>Private ligaer</h3>
      <p>Alle er med i den fælles stilling. Du kan også oprette en privat liga og invitere andre med en kode eller et link. Her ser I kun jeres egne hold. Du bruger det samme hold i alle ligaer.</p>

      <h3>Er der noget galt?</h3>
      <p>Tryk på &quot;Meld en fejl&quot; øverst på siden, hvis en rytter mangler, eller hans point ser forkerte ud.</p>
    </article>
  );
}
