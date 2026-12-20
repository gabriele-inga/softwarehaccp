import type { Sessione } from '../api/schemi.js';

/** Da quanti secondi prima della chiusura compare l'avviso. */
export const SOGLIA_AVVISO_SECONDI = 120;

export interface Scadenza {
  /** Secondi che restano prima che il servizio chiuda la sessione. */
  resta: number;
  /** `inattivita`: si può restare dentro. `assoluta`: dopo 12 ore si esce comunque. */
  motivo: 'inattivita' | 'assoluta';
}

/**
 * Quanto manca alla chiusura, partendo dai secondi contati dal servizio (`ricevutaIl` è quando è
 * arrivata la risposta). Vince la scadenza più vicina; a parità quella assoluta, che non si rinnova.
 */
export function calcolaScadenza(
  scadenze: Sessione['scadenze'],
  ricevutaIl: number,
  adesso: number,
): Scadenza {
  const passati = Math.max(0, (adesso - ricevutaIl) / 1000);
  const inattivita = scadenze.inattivitaTraSecondi - passati;
  const assoluta = scadenze.assolutaTraSecondi - passati;
  return assoluta <= inattivita
    ? { resta: Math.max(0, assoluta), motivo: 'assoluta' }
    : { resta: Math.max(0, inattivita), motivo: 'inattivita' };
}
