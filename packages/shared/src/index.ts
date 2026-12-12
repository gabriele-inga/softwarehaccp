export * from './anagrafica.js';
export * from './audit-log.js';
export * from './api.js';
export * from './auth.js';
export * from './dashboard.js';
export * from './documenti.js';
export * from './export.js';
export * from './fornitori.js';
export * from './addetti.js';
export * from './dispositivi.js';
export * from './piano-pulizie.js';
export * from './infestanti.js';
export * from './attrezzature.js';
export * from './manutenzioni.js';
export * from './formazione.js';
export * from './piano-haccp.js';
export * from './riferimenti.js';
export * from './pericoli.js';
export * from './revisioni-piano.js';
export * from './notifiche.js';
export * from './email.js';
export * from './firme.js';
export * from './permessi.js';
export * from './pianificazione.js';
export * from './nc.js';
export * from './persone.js';
export * from './piani.js';
export * from './punti.js';
export * from './registrazioni.js';
export * from './legale.js';
export * from './errori-remoti.js';
export * from './password-comuni.js';
export * from './antivirus.js';
export * from './registri.js';
export * from './sedi.js';

import { FUSO_ORARIO, LOCALE } from './fuso.js';

export { FUSO_ORARIO, LOCALE } from './fuso.js';

/** Formatta una data per la UI e gli export nel fuso orario di riferimento (es. "29/09/2026"). */
export function formattaData(data: Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: FUSO_ORARIO,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(data);
}
export * from './user-agent.js';
export * from './lotti.js';
export * from './ispezione.js';
export * from './calendario.js';
export * from './verifiche.js';
export * from './modelli-documento.js';
export * from './report.js';
export * from './diagramma.js';
// ── corsia A ──
export * from './manuali.js';
export * from './dati-legali.js';
export * from './accesso-ispettore.js';
export * from './preparazione-controllo.js';
export * from './strumenti.js';
export * from './riesame.js';
export * from './analisi.js';
export * from './analisi-esempi.js';
export * from './procedure.js';
export * from './manuale-autocontrollo.js';

// ── fine corsia A ──
// ── corsia B ──

// ── fine corsia B ──
