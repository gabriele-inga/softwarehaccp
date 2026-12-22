/** Le chiamate al servizio usate da accesso, attivazione, guscio e impostazioni (§4). */
import type { Ricerca } from '../pagine/clienti/ricerca.js';
import type { FiltriRegistro } from '../pagine/registro/filtri-registro.js';
import { richiesta, richiestaFile, type Lettura } from './client.js';
import {
  schemaAttivita,
  schemaCodiciRecupero,
  schemaElencoAziende,
  schemaEtichette,
  schemaNovita,
  schemaOperatori,
  schemaPreparaAttivazione,
  schemaRegistro,
  schemaScheda,
  schemaSecondoFattore,
  schemaSessione,
  schemaSessioni,
  schemaUtilizzo,
  schemaVerificaAttivazione,
  schemaVerificaRegistro,
} from './schemi.js';

/** Un codice a 6 cifre dell'app oppure un codice di recupero, mai tutti e due. */
export type Conferma = { codice: string } | { codiceRecupero: string };

/** Vista, filtri, ordine e testo cercato: gli stessi campi per l'elenco e per l'esportazione. */
export type RicercaAziende = Omit<Ricerca, 'pagina'> & { cerca?: string };

export const PERIODI_UTILIZZO = ['7', '30', '90', '365'] as const;
export type PeriodoUtilizzo = (typeof PERIODI_UTILIZZO)[number];

/** Giorni di Roma, compresi. */
export interface Finestra {
  dal: string;
  al: string;
}

/** I parametri di una lettura, senza quelli che mancano. */
function parametri(valori: Record<string, string | number | undefined>): string {
  const scelti = Object.entries(valori).flatMap(([k, v]) =>
    v === undefined ? [] : [[k, String(v)]],
  );
  return scelti.length > 0 ? `?${new URLSearchParams(scelti).toString()}` : '';
}

const azienda = (id: string) => `/aziende/${encodeURIComponent(id)}`;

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
  /** Che cosa è cambiato dopo il numero `dopo`. Non rinnova la sessione e non dà dati (F-358). */
  novita: (dopo: number, segnale?: AbortSignal) =>
    richiesta(`/novita${parametri({ dopo })}`, { schema: schemaNovita, segnale }),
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
  cercaAziende: (dati: RicercaAziende & { pagina: number; perPagina: number }, come?: Lettura) =>
    richiesta('/aziende/cerca', {
      metodo: 'POST',
      corpo: dati,
      schema: schemaElencoAziende,
      ...come,
    }),
  etichette: (come?: Lettura) => richiesta('/etichette', { schema: schemaEtichette, ...come }),
  /** Il CSV con le stesse aziende dell'elenco, tutte le pagine. Vuole un codice nuovo dell'app. */
  esportaAziende: (dati: RicercaAziende & { codice: string }) =>
    richiestaFile('/aziende/esporta', dati),

  scheda: (id: string, come?: Lettura) => richiesta(azienda(id), { schema: schemaScheda, ...come }),
  utilizzo: (id: string, periodo: PeriodoUtilizzo, segnale?: AbortSignal) =>
    richiesta(`${azienda(id)}/utilizzo${parametri({ periodo })}`, {
      schema: schemaUtilizzo,
      segnale,
    }),
  /** Senza finestra: gli ultimi 7 giorni. */
  attivita: (
    id: string,
    { modulo, finestra }: { modulo?: string | undefined; finestra?: Finestra | undefined },
    segnale?: AbortSignal,
  ) =>
    richiesta(`${azienda(id)}/attivita${parametri({ ...finestra, modulo })}`, {
      schema: schemaAttivita,
      segnale,
    }),
  /** Chiede un calcolo nuovo per tutte le aziende: 202 subito, uno ogni 5 minuti (429). */
  ricalcola: () => richiesta('/riepiloghi/ricalcola', { metodo: 'POST' }),

  // ── Registro ──
  operatori: (segnale?: AbortSignal) =>
    richiesta('/operatori', { schema: schemaOperatori, segnale }),
  /** `primaDi` è il progressivo dell'ultima riga vista: così non se ne saltano mentre crescono. */
  registro: (filtri: FiltriRegistro, primaDi: number | undefined, segnale?: AbortSignal) =>
    richiesta(
      `/registro${parametri({
        dal: filtri.dal,
        al: filtri.al,
        operatoreId: filtri.chi,
        gruppo: filtri.gruppo,
        aziendaId: filtri.azienda,
        automatiche: filtri.automatiche,
        primaDi,
      })}`,
      { schema: schemaRegistro, segnale },
    ),
  /** Ricalcola tutta la catena: una al minuto per tutti (429). */
  verificaRegistro: () => richiesta('/registro/verifica', { schema: schemaVerificaRegistro }),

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
