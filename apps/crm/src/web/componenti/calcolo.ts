/** Quando sono stati calcolati i numeri che si vedono, e se nel frattempo ce ne sono di nuovi. */
import { it } from '../i18n/it.js';
import { giorno } from '../pagine/clienti/testi-riga.js';
import { dataOra, ora } from './ora.js';

/**
 * La sessione dice quando è **finito** l'ultimo calcolo, i dati a che istante si riferiscono: tra i
 * due passa la durata del calcolo. Sotto questa distanza è lo stesso calcolo.
 */
const STESSO_CALCOLO_MS = 5 * 60_000;

export function ciSonoNumeriNuovi(
  sessione: string | null | undefined,
  mostrati: string | null,
): boolean {
  if (!sessione || !mostrati) return false;
  return Date.parse(sessione) - Date.parse(mostrati) > STESSO_CALCOLO_MS;
}

/** «oggi alle 10:00» se è di oggi, altrimenti data e ora. */
export function quandoCalcolato(iso: string, oggi: string): string {
  const quando = dataOra(iso);
  return quando.startsWith(giorno(oggi))
    ? it.clienti.calcolatoOggi(ora(iso))
    : it.clienti.calcolatoIl(quando);
}
