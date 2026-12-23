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
export * from './procedure-risolte.js'; // issue #186
export * from './ricerca.js';
export * from './dati-normativi/pacchetti-tipologia.js';
export * from './questionario-piano.js';
export * from './manuale-autocontrollo.js';
export * from './lotti-produzione.js';
export * from './spedizioni.js';
export * from './tracciabilita.js';
export * from './fabbisogno.js';
export * from './richiami.js';
export * from './food-cost.js';
export * from './statistiche.js';
export * from './emergenze.js';
export * from './cruscotto-produzione.js';
export * from './testi-documento.js';
export * from './avviso-richiamo.js';
export * from './planimetrie.js';
export * from './qualifica-fornitori.js';
export * from './qualifica-fornitori-esempi.js';
export * from './cultura-sicurezza.js';
export * from './conservazione.js';
export * from './csv-tabella.js'; // F-279
export * from './csv-fornitori.js'; // F-280
export * from './csv-addetti.js'; // F-282
export * from './numeri.js'; // F-400
export * from './plausibilita.js'; // F-400
export * from './verbali.js'; // F-436

// ── fine corsia A ──
// ── corsia B ──
export * from './allergeni.js';
export * from './contaminazione.js';
export * from './csv-ricette.js';
export * from './etichetta.js';
export * from './etichette-interne.js';
export * from './gs1.js';
export * from './layout-etichetta.js';
export * from './adatta-etichetta.js';
export * from './etichette-export.js';
export * from './traduzioni-etichetta.js';
export * from './banca-dati.js';
export * from './formati-stampa.js';
export * from './giacenze.js';
export * from './push.js';
export * from './stampe-etichetta.js';
export * from './materie-prime.js';
export * from './menu-allergeni.js';
export * from './nutrizione.js';
export * from './ricette.js';
export * from './scheda-prodotto.js';
export * from './rifiuti.js';
export * from './organigramma.js';
export * from './regioni.js';
export * from './regionale.js';
export * from './igiene-personale.js';
export * from './prodotti-pulizia.js';
// ── fine corsia B ──
