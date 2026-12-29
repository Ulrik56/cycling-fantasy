import React, { useState } from 'react';

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ø/g, 'o').replace(/Ø/g, 'O').replace(/å/g, 'a').replace(/Å/g, 'A')
  .replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/['‘’]/g, '');

export const searchKey = (s) => plain(s).toLowerCase();
export const num = (n) => n.toLocaleString('da-DK');

export function Foto({ name }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="cf-foto" aria-hidden="true">{name.slice(0, 2)}</span>;
  return <img className="cf-foto" alt="" loading="lazy" src={encodeURI(`/images/riders/${plain(name)}.webp`)} onError={() => setFailed(true)} />;
}
