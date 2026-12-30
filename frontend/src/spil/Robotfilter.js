import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { TURNSTILE_SITEKEY } from './config';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading;
const script = () => {
  loading = loading || new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true;
    s.onload = resolve;
    s.onerror = () => { loading = null; s.remove(); reject(new Error('Robotfilteret kunne ikke hentes.')); };
    document.head.appendChild(s);
  });
  return loading;
};

// Cloudflare Turnstile. De fleste mærker intet til det. getToken() venter, til filteret har svaret.
// Hvert svar kan kun bruges én gang, så der hentes et nyt til næste forsøg.
// Kan filteret ikke hentes, fortsætter vi uden svar. Så er det serveren, der siger nej.
const Robotfilter = forwardRef(function Robotfilter(_props, ref) {
  const box = useRef(null);
  const widget = useRef(null);
  const state = useRef({ token: null, waiting: null });

  useEffect(() => {
    if (!TURNSTILE_SITEKEY) return undefined;
    let open = true;
    const answer = (token) => { state.current.token = token; state.current.waiting?.(token); state.current.waiting = null; };
    script().then(() => {
      if (!open) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITEKEY, theme: 'dark', language: 'da', size: 'flexible', appearance: 'interaction-only',
        callback: answer, 'error-callback': () => { answer(undefined); return true; }, 'expired-callback': () => { state.current.token = null; },
      });
    }).catch(() => {});
    return () => { open = false; if (widget.current) window.turnstile?.remove(widget.current); };
  }, []);

  useImperativeHandle(ref, () => ({
    async getToken() {
      if (!TURNSTILE_SITEKEY) return undefined;
      try { await script(); } catch (e) { return undefined; }
      const token = state.current.token || await new Promise((resolve) => {
        const t = setTimeout(resolve, 60000);
        state.current.waiting = (v) => { clearTimeout(t); resolve(v); };
      });
      state.current.token = null;
      if (widget.current) window.turnstile.reset(widget.current);
      return token;
    },
  }), []);

  return TURNSTILE_SITEKEY ? <div ref={box} className="cf-robot" /> : null;
});
export default Robotfilter;
