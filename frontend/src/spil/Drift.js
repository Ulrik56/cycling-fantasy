import React from 'react';

const when = (iso) => new Date(iso).toLocaleString('da-DK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Kører alt det automatiske? Problemerne står øverst.
export default function Drift({ status }) {
  if (!status) return <div className="cf-panel"><h2>Automatisk opdatering</h2><p className="cf-error">Status kunne ikke hentes.</p></div>;
  const problems = status.filter((s) => s.problem).length;
  return (
    <div className="cf-panel">
      <h2>Automatisk opdatering</h2>
      <p className={problems ? 'cf-error' : 'cf-ok'}>{problems ? `${problems} ting kræver, at du kigger på det.` : 'Alt kører, som det skal.'}</p>
      <ul className="cf-status">
        {status.map((s) => (
          <li key={s.title} data-problem={s.problem ? true : undefined}>
            <strong>{s.title}</strong>
            <span>{s.problem ? 'Problem' : s.last_ok && when(s.last_ok)}</span>
            {s.problem && <p>{s.problem}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
