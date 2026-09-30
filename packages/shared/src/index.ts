export * from './anagrafica.js';
export * from './api.js';
export * from './auth.js';
export * from './email.js';
export * from './permessi.js';
export * from './piani.js';
export * from './punti.js';
export * from './registri.js';
export * from './sedi.js';

/** Fuso orario di riferimento per finestre dei controlli e date mostrate all'utente. */
export const FUSO_ORARIO = 'Europe/Rome';

/** Unica lingua supportata al momento (Q-109). */
export const LOCALE = 'it-IT';

/** Formatta una data per la UI e gli export nel fuso orario di riferimento (es. "29/09/2026"). */
export function formattaData(data: Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: FUSO_ORARIO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(data);
}
