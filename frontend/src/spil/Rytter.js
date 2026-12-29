import React, { useState } from 'react';

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ø/g, 'o').replace(/Ø/g, 'O').replace(/å/g, 'a').replace(/Å/g, 'A')
  .replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/['‘’]/g, '');

// Billedfiler, hvor navnet er et andet end UCI's.
const FILES = {
  'LANDA MEANA MIKEL': 'LANDA Mikel', 'MARTINEZ POVEDA Daniel Felipe': 'MARTINEZ Daniel Felipe',
  'GAVIRIA RENDON Fernando': 'Fernando Gaviria', 'PERICAS CAPDEVILA Adria': 'PERICAS Adria',
  'PLAPP Lucas': 'PLAPP Luke', 'TORRES ARIAS Pablo': 'TORRES Pablo', 'VINGEGAARD HANSEN Jonas': 'VINGEGAARD Jonas',
  'PHILIPSEN Albert': 'WITHEN PHILIPSEN Albert', 'LUND ANDRESEN Tobias': 'ANDRESEN Tobias Lund',
  'COSNEFROY Benoit': 'Benoit Cosnefroy', 'BJERG Mikkel Norsgaard': 'BJERG Mikkel',
  'RODRIGUEZ CANO Carlos': 'RODRIGUEZ Carlos', 'POOLE Max': 'POOLE Max David',
};

export const searchKey = (s) => plain(s).toLowerCase();
export const num = (n) => n.toLocaleString('da-DK', { maximumFractionDigits: 2 });

export function Foto({ name }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className="cf-foto" aria-hidden="true">{name.slice(0, 2)}</span>;
  return <img className="cf-foto" alt="" loading="lazy" src={encodeURI(`/images/riders/${plain(FILES[plain(name)] || name)}.webp`)} onError={() => setFailed(true)} />;
}

// Foto, navn og hold. Åbner rytterens profil.
export function RytterKnap({ rider, onOpen }) {
  return (
    <button type="button" className="cf-rider" disabled={!rider.cyclist_id} onClick={() => onOpen(rider.cyclist_id)}>
      <Foto name={rider.name} />
      <span className="cf-name">{rider.name}<small>{rider.team}{rider.neo && ' · ny professionel'}</small></span>
    </button>
  );
}
