// Et invitationslink ser sådan ud: cykelmanager.dk/#liga-ABCDEFGH
// Koden gemmes i browseren, så den også er der, når man lige skal oprette en bruger først.
const KEY = 'cf-liga';
export const showCode = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;
export const inviteLink = (code) => `${window.location.origin}/#liga-${code}`;
export const codeFromHash = (hash) => /^#liga-([a-z0-9-]{4,20})$/i.exec(hash)?.[1].replace(/-/g, '').toUpperCase() || null;

export const savedInvite = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
export const saveInvite = (code) => { try { if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY); } catch (e) { /* privat vindue */ } };

// Flytter koden fra adressen til browserens hukommelse.
export const takeInvite = () => {
  const code = codeFromHash(window.location.hash);
  if (!code) return savedInvite();
  saveInvite(code);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return code;
};
