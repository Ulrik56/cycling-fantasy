import React, { useState } from 'react';
import App from '../App';
import Spil from './Spil';
import { isConfigured } from './config';
import './spil.css';

// Indtil Supabase er sat op i config.js, viser siden præcis det samme som før.
export default function Root() {
  const [side, setSide] = useState('2027');
  if (!isConfigured) return <App />;
  return (
    <>
      <nav className="cf-nav" aria-label="Sæson">
        {[['2027', 'Sæson 2027'], ['2026', 'Sæson 2026']].map(([id, label]) => (
          <button key={id} aria-current={side === id ? 'page' : undefined} onClick={() => setSide(id)}>{label}</button>
        ))}
      </nav>
      {side === '2027' ? <Spil /> : <App />}
    </>
  );
}
