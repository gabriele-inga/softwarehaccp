import { Avviso } from '@haccp/ui';
import { CODICI_ERRORE as C, eErroreApi } from '../api/errori.js';
import { it } from '../i18n/it.js';
import { oraTra } from './ora.js';

/** Codici del servizio (F-343) con una frase loro; gli altri hanno quella del loro stato. */
const FRASI_PER_CODICE: Record<string, string> = {
  [C.confermaErrata]: it.errori.confermaErrata,
  [C.passwordNonAccettata]: it.errori.passwordNonAccettata,
  [C.occupato]: it.errori.occupato,
  [C.hostNonAmmesso]: it.errori.richiestaNonAmmessa,
  [C.richiestaNonAmmessa]: it.errori.richiestaNonAmmessa,
  [C.validazione]: it.errori.datiNonValidi,
  [C.nonTrovato]: it.errori.nonTrovato,
};

/**
 * La frase da mostrare per un errore del servizio. Mai il testo che arriva dal servizio: solo
 * frasi di `it.ts`, scelte dallo stato e dal codice.
 */
export function fraseErrore(errore: unknown, adesso = new Date()): string {
  if (!eErroreApi(errore)) return it.errori.generico;
  if (errore.stato === 429) {
    return errore.riprovaTraSecondi === undefined
      ? it.errori.bloccato
      : it.errori.bloccatoFinoAlle(oraTra(errore.riprovaTraSecondi, adesso));
  }
  if (errore.stato === 0) return it.errori.rete;
  const frase = FRASI_PER_CODICE[errore.codice];
  if (frase !== undefined) return frase;
  return errore.stato >= 500 ? it.errori.servizio : it.errori.generico;
}

/** Avviso d'errore annunciato subito ai lettori di schermo. */
export function AvvisoErrore({ errore }: { errore: unknown }) {
  return (
    <Avviso tono="critico" role="alert">
      <p>{fraseErrore(errore)}</p>
    </Avviso>
  );
}
