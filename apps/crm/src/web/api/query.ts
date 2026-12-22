/** TanStack Query: client con gestione uniforme della sessione finita e query condivise. */
import {
  infiniteQueryOptions,
  keepPreviousData,
  MutationCache,
  QueryCache,
  QueryClient,
  queryOptions,
  skipToken,
} from '@tanstack/react-query';
import { PER_PAGINA, type Ricerca } from '../pagine/clienti/ricerca.js';
import { giorniPrima } from '../pagine/clienti/testi-riga.js';
import type { FiltriRegistro } from '../pagine/registro/filtri-registro.js';
import { chiamate, type Finestra, type PeriodoUtilizzo } from './chiamate.js';
import type { Lettura } from './client.js';
import { eNonAutenticato, ritentabile } from './errori.js';
import { unisciElenco, unisciScheda, type Annuncio, type InSospeso } from './novita.js';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: {
      senzaRitornoAllAccesso?: boolean;
      /**
       * Solo per ciò che la pagina può rileggere da sola (F-358): la stessa lettura, fatta come dice
       * `aggiornamento.ts`, a partire dai dati che si vedono.
       */
      rileggi?: (come: Lettura, prima: unknown) => Promise<unknown>;
      /** Che cosa dei dati nuovi entra in quelli che si vedono. Se manca, tutto. */
      unisci?: (prima: unknown, dopo: unknown) => { dati: unknown; daAggiornare: boolean };
    };
  }
}

const TENTATIVI_MASSIMI = 2;

/** Ogni quanto la pagina chiede al servizio quanto manca alla scadenza (non rinnova niente). */
export const INTERVALLO_CONTROLLO_SESSIONE_MS = 60_000;

/**
 * Le chiamate segnate così rispondono 401 per un motivo loro (codice sbagliato all'accesso):
 * non vogliono dire «sessione finita» e non devono riportare alla pagina di accesso.
 */
export const SENZA_RITORNO_ALL_ACCESSO = { senzaRitornoAllAccesso: true } as const;

export interface OpzioniQueryClient {
  /** Chiamata a ogni 401 di una rotta protetta: porta alla pagina di accesso. */
  suSessioneFinita: () => void;
}

/**
 * Nessuna richiesta parte da sola (C-1): il servizio conta come attività ogni richiesta diversa
 * da `GET /api/sessione`, quindi un ricaricamento automatico terrebbe aperta una sessione
 * abbandonata. I dati si chiedono quando l'operatore apre una pagina o preme un pulsante; dopo un
 * errore c'è «Riprova». La sola eccezione è `querySessione`; `richieste-automatiche.test.ts`
 * vieta di riaccendere queste opzioni altrove.
 */
const NIENTE_DI_AUTOMATICO = {
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  refetchInterval: false,
  retry: false,
  // Senza rete si fallisce subito: con il valore predefinito la richiesta resterebbe in attesa e
  // partirebbe da sola al ritorno della rete.
  networkMode: 'always',
} as const;

export function creaQueryClient({ suSessioneFinita }: OpzioniQueryClient): QueryClient {
  const suErrore = (errore: unknown, meta: Record<string, unknown> | undefined) => {
    if (eNonAutenticato(errore) && !meta?.senzaRitornoAllAccesso) suSessioneFinita();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: (e, query) => suErrore(e, query.meta) }),
    mutationCache: new MutationCache({
      onError: (e, _variabili, _contesto, mutazione) => suErrore(e, mutazione.meta),
    }),
    defaultOptions: {
      queries: {
        ...NIENTE_DI_AUTOMATICO,
        staleTime: 30_000,
        // Niente dati dei clienti lasciati in memoria più del necessario.
        gcTime: 5 * 60_000,
      },
      // Le modifiche non si ripetono da sole.
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}

export const chiaviQuery = {
  sessione: ['sessione'] as const,
  sessioni: ['sessioni'] as const,
  entratoConRecupero: ['entrato-con-recupero'] as const,
  testoCercato: ['testo-cercato'] as const,
  aziende: ['aziende'] as const,
  etichette: ['etichette'] as const,
  ultimoElenco: ['ultimo-elenco'] as const,
  scheda: (id: string) => ['scheda', id] as const,
  utilizzo: (id: string) => ['utilizzo', id] as const,
  attivita: (id: string) => ['attivita', id] as const,
  operatori: ['operatori'] as const,
  registro: ['registro'] as const,
  inSospeso: ['in-sospeso'] as const,
  annuncio: ['annuncio'] as const,
};

/**
 * Chi è dentro e quanto manca alla scadenza. È la sola che si richiede da sola: ogni minuto, quando
 * si torna sulla scheda o in rete, e di nuovo dopo un errore. Il servizio non la conta come
 * attività (§10.1), quindi non tiene aperta la sessione.
 */
export const querySessione = queryOptions({
  queryKey: chiaviQuery.sessione,
  queryFn: ({ signal }) => chiamate.sessione(signal),
  staleTime: 0,
  refetchInterval: INTERVALLO_CONTROLLO_SESSIONE_MS,
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  // Un 4xx non cambia riprovando: si ritenta solo su rete assente ed errori del servizio.
  retry: (tentativi, errore) => tentativi < TENTATIVI_MASSIMI && ritentabile(errore),
});

export const querySessioni = queryOptions({
  queryKey: chiaviQuery.sessioni,
  queryFn: ({ signal }) => chiamate.sessioni(signal),
});

/**
 * Se in questa sessione si è entrati con un codice di recupero (P-002). Lo sa solo la pagina di
 * accesso, che lo segna qui: nessuna richiesta, solo memoria, e sparisce con l'uscita.
 */
export const queryEntratoConRecupero = queryOptions<boolean>({
  queryKey: chiaviQuery.entratoConRecupero,
  queryFn: skipToken,
  staleTime: Infinity,
});

export function segnaEntratoConRecupero(queryClient: QueryClient): void {
  queryClient.setQueryData(queryEntratoConRecupero.queryKey, true);
}

/** I codici sono stati rifatti: l'avviso non serve più. */
export function dimenticaRecupero(queryClient: QueryClient): void {
  queryClient.setQueryData(queryEntratoConRecupero.queryKey, false);
}

/**
 * Una pagina dell'elenco delle aziende. Mentre arriva quella nuova restano le righe di prima. Ogni
 * richiesta va nel registro e rinnova la sessione: parte solo quando cambia ciò che si guarda.
 */
export const queryAziende = ({ pagina = 1, ...ricerca }: Ricerca, cerca: string) => {
  const leggi = (come: Lettura) =>
    chiamate.cercaAziende(
      { ...ricerca, ...(cerca ? { cerca } : {}), pagina, perPagina: PER_PAGINA },
      come,
    );
  return queryOptions({
    queryKey: [...chiaviQuery.aziende, ricerca, pagina, cerca] as const,
    queryFn: ({ signal }) => leggi({ segnale: signal }),
    meta: { rileggi: leggi, unisci: unisciElenco },
    placeholderData: keepPreviousData,
  });
};

/** Le etichette per il filtro. Se il servizio non le dà, il filtro non c'è: il resto funziona. */
export const queryEtichette = queryOptions({
  queryKey: chiaviQuery.etichette,
  queryFn: ({ signal }) => chiamate.etichette({ segnale: signal }),
  meta: { rileggi: chiamate.etichette },
});

/**
 * Il testo cercato nell'elenco. Può contenere dati di persone: sta solo in memoria, mai
 * nell'indirizzo o negli archivi del browser. Si ritrova tornando all'elenco, si perde ricaricando
 * la pagina e sparisce con l'uscita, che svuota tutta la memoria.
 */
export const queryTestoCercato = queryOptions<string>({
  queryKey: chiaviQuery.testoCercato,
  queryFn: skipToken,
  staleTime: Infinity,
  gcTime: Infinity,
});

/** Vista, filtri, ordine e pagina dell'ultimo elenco visto, per «Torna ai clienti». In memoria. */
export const queryUltimoElenco = queryOptions<Ricerca>({
  queryKey: chiaviQuery.ultimoElenco,
  queryFn: skipToken,
  staleTime: Infinity,
  gcTime: Infinity,
});

/**
 * Ciò che è cambiato e non si è aggiornato da solo: si rilegge premendo «Aggiorna» (F-358). Come
 * l'annuncio per i lettori di schermo sta solo in memoria: lo scrive `aggiornamento.ts`.
 */
export const queryInSospeso = queryOptions<InSospeso>({
  queryKey: chiaviQuery.inSospeso,
  queryFn: skipToken,
  staleTime: Infinity,
});
export const queryAnnuncio = queryOptions<Annuncio>({
  queryKey: chiaviQuery.annuncio,
  queryFn: skipToken,
  staleTime: Infinity,
});

// ── Scheda ──

export const queryScheda = (id: string) =>
  queryOptions({
    queryKey: chiaviQuery.scheda(id),
    queryFn: ({ signal }) => chiamate.scheda(id, { segnale: signal }),
    meta: { rileggi: (come) => chiamate.scheda(id, come), unisci: unisciScheda },
  });

export const queryUtilizzo = (id: string, periodo: PeriodoUtilizzo) =>
  queryOptions({
    queryKey: [...chiaviQuery.utilizzo(id), periodo] as const,
    queryFn: ({ signal }) => chiamate.utilizzo(id, periodo, signal),
    placeholderData: keepPreviousData,
  });

const GIORNI_ATTIVITA = 7;

/**
 * L'attività a finestre di 7 giorni. Quella dopo finisce nell'ultimo giorno con operazioni prima di
 * questa (`precedente`): nessun giorno saltato né ripetuto, e nessuna finestra vuota.
 */
export const queryAttivita = (id: string, modulo: string | undefined) =>
  infiniteQueryOptions({
    queryKey: [...chiaviQuery.attivita(id), modulo] as const,
    queryFn: ({ pageParam, signal }) =>
      chiamate.attivita(id, { modulo, finestra: pageParam }, signal),
    initialPageParam: undefined as Finestra | undefined,
    getNextPageParam: ({ precedente }): Finestra | undefined =>
      precedente === null
        ? undefined
        : { dal: giorniPrima(precedente, GIORNI_ATTIVITA - 1), al: precedente },
    placeholderData: keepPreviousData,
  });

// ── Registro ──

export const queryOperatori = queryOptions({
  queryKey: chiaviQuery.operatori,
  queryFn: ({ signal }) => chiamate.operatori(signal),
});

export const queryRegistro = (filtri: FiltriRegistro) =>
  infiniteQueryOptions({
    queryKey: [...chiaviQuery.registro, filtri] as const,
    queryFn: ({ pageParam, signal }) => chiamate.registro(filtri, pageParam, signal),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: ({ righe, altre }) => (altre ? righe.at(-1)?.progressivo : undefined),
    placeholderData: keepPreviousData,
  });
