/** Le chiamate al servizio usate da accesso, attivazione, guscio e impostazioni (§4). */
import type { Ricerca } from '../pagine/clienti/ricerca.js';
import { richiesta, richiestaFile } from './client.js';
import {
  schemaCodiciRecupero,
  schemaElencoAziende,
  schemaEtichette,
  schemaPreparaAttivazione,
  schemaSecondoFattore,
  schemaSessione,
  schemaSessioni,
  schemaVerificaAttivazione,
} from './schemi.js';

/** Un codice a 6 cifre dell'app oppure un codice di recupero, mai tutti e due. */
export type Conferma = { codice: string } | { codiceRecupero: string };

/** Vista, filtri, ordine e testo cercato: gli stessi campi per l'elenco e per l'esportazione. */
export type RicercaAziende = Omit<Ricerca, 'pagina'> & { cerca?: string };

export const chiamate = {
  // ── Accesso (pubbliche) ──
  /**
   * Primo passo: sempre 200 (`{ prossimoPasso: 'codice' }`) con il cookie della sfida, anche se
   * email o password sono sbagliate; 429 se bloccato. La risposta non dice niente: non si legge.
   */
  accessoPassword: (dati: { email: string; password: string }) =>
    richiesta('/accesso/password', { metodo: 'POST', corpo: dati }),
  /** Secondo passo: 204 con la sessione, 401 `CREDENZIALI_NON_VALIDE` sempre uguale, 429. */
  accessoCodice: (conferma: Conferma) =>
    richiesta('/accesso/codice', { metodo: 'POST', corpo: conferma }),

  // ── Attivazione (pubbliche) ──
  attivazioneVerifica: (token: string) =>
    richiesta('/attivazione/verifica', {
      metodo: 'POST',
      corpo: { token },
      schema: schemaVerificaAttivazione,
    }),
  attivazionePrepara: (dati: { token: string; password?: string; codice?: string }) =>
    richiesta('/attivazione/prepara', {
      metodo: 'POST',
      corpo: dati,
      schema: schemaPreparaAttivazione,
    }),
  attivazioneCompleta: (dati: { token: string; codice: string }) =>
    richiesta('/attivazione/completa', {
      metodo: 'POST',
      corpo: dati,
      schema: schemaCodiciRecupero,
    }),

  // ── Sessione ──
  sessione: (segnale?: AbortSignal) => richiesta('/sessione', { schema: schemaSessione, segnale }),
  /**
   * «Resta dentro»: 204, rinnova l'inattività e va nel registro (`sessione.rinnovata`). La lettura
   * di `/sessione` invece non rinnova niente (§10.1).
   */
  restaDentro: () => richiesta('/sessione/rinnova', { metodo: 'POST' }),
  uscita: () => richiesta('/uscita', { metodo: 'POST' }),
  uscitaOvunque: () => richiesta('/uscita-ovunque', { metodo: 'POST' }),
  sessioni: (segnale?: AbortSignal) => richiesta('/sessioni', { schema: schemaSessioni, segnale }),
  chiudiSessione: (id: string) =>
    richiesta(`/sessioni/${encodeURIComponent(id)}`, { metodo: 'DELETE' }),

  // ── Aziende ──
  /** Sola lettura: è una `POST` perché il testo cercato non deve stare in un indirizzo (S-34). */
  cercaAziende: (
    dati: RicercaAziende & { pagina: number; perPagina: number },
    segnale?: AbortSignal,
  ) =>
    richiesta('/aziende/cerca', {
      metodo: 'POST',
      corpo: dati,
      schema: schemaElencoAziende,
      segnale,
    }),
  etichette: (segnale?: AbortSignal) =>
    richiesta('/etichette', { schema: schemaEtichette, segnale }),
  /** Il CSV con le stesse aziende dell'elenco, tutte le pagine. Vuole un codice nuovo dell'app. */
  esportaAziende: (dati: RicercaAziende & { codice: string }) =>
    richiestaFile('/aziende/esporta', dati),

  // ── Profilo (sessione + conferma) ──
  cambiaPassword: (dati: { passwordAttuale: string; passwordNuova: string; codice: string }) =>
    richiesta('/profilo/password', { metodo: 'POST', corpo: dati }),
  secondoFattorePrepara: (dati: { passwordAttuale: string } & Conferma) =>
    richiesta('/profilo/secondo-fattore/prepara', {
      metodo: 'POST',
      corpo: dati,
      schema: schemaSecondoFattore,
    }),
  secondoFattoreConferma: (codice: string) =>
    richiesta('/profilo/secondo-fattore/conferma', {
      metodo: 'POST',
      corpo: { codice },
      schema: schemaCodiciRecupero,
    }),
  nuoviCodiciRecupero: (dati: { passwordAttuale: string; codice: string }) =>
    richiesta('/profilo/codici-recupero', {
      metodo: 'POST',
      corpo: dati,
      schema: schemaCodiciRecupero,
    }),
};
