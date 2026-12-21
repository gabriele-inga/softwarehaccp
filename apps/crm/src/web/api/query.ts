/** TanStack Query: client con gestione uniforme della sessione finita e query condivise. */
import {
  keepPreviousData,
  MutationCache,
  QueryCache,
  QueryClient,
  queryOptions,
  skipToken,
} from '@tanstack/react-query';
import { PER_PAGINA, type Ricerca } from '../pagine/clienti/ricerca.js';
import { chiamate } from './chiamate.js';
import { eNonAutenticato, ritentabile } from './errori.js';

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
export const queryAziende = ({ pagina = 1, ...ricerca }: Ricerca, cerca: string) =>
  queryOptions({
    queryKey: [...chiaviQuery.aziende, ricerca, pagina, cerca] as const,
    queryFn: ({ signal }) =>
      chiamate.cercaAziende(
        { ...ricerca, ...(cerca ? { cerca } : {}), pagina, perPagina: PER_PAGINA },
        signal,
      ),
    placeholderData: keepPreviousData,
  });

/** Le etichette per il filtro. Se il servizio non le dà, il filtro non c'è: il resto funziona. */
export const queryEtichette = queryOptions({
  queryKey: chiaviQuery.etichette,
  queryFn: ({ signal }) => chiamate.etichette(signal),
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
