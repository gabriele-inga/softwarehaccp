/** F-346: le soglie delle misure, in un solo punto (docs/12-crm.md §2.3). Giorni di Roma. */
export const SOGLIE = {
  /** Senza accessi da tanti giorni (o mai entrata, da tanti giorni dall'iscrizione). */
  daSeguire: 7,
  aRischio: 14,
  /** Finestra lunga delle operazioni e durata dell'avvio. */
  mese: 30,
  /** «In prova in scadenza»: fine prova entro tanti giorni, comprese le scadute. */
  inScadenza: 7,
} as const;
/** Passi di avvio: sede, invito, giro guidato, prima registrazione. */
export const PASSI_AVVIO = 4;
