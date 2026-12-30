import React from 'react';
import Flag from '../Flag';
import { SEASON } from './config';

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ø/g, 'o').replace(/Ø/g, 'O').replace(/å/g, 'a').replace(/Å/g, 'A')
  .replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/['‘’]/g, '');

export const searchKey = (s) => plain(s).toLowerCase();
export const num = (n) => n.toLocaleString('da-DK', { maximumFractionDigits: 2 });

export const teamText = (r) => (r.registered && r.team ? r.team : `Intet hold bekræftet ${SEASON}`);

// Rytterens første år som professionel.
export const NeoPro = () => <span className="cf-neo" title="Førsteårsprofessionel">NeoPro</span>;

// Flag, navn og hold. Åbner rytterens profil.
export function RytterKnap({ rider, onOpen }) {
  return (
    <button type="button" className="cf-rider" disabled={!rider.cyclist_id} onClick={() => onOpen(rider.cyclist_id)}>
      <Flag nation={rider.nation} />
      <span className="cf-name">{rider.name}{rider.neo && <> <NeoPro /></>}<small>{teamText(rider)}</small></span>
    </button>
  );
}
