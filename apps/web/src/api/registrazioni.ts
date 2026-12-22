/** F-032/F-033: schermata "Oggi" e invio delle registrazioni (aggiorna "Oggi" senza ricaricare). */
import {
  schemaCompilazione,
  schemaEsitoRegistrazione,
  schemaOggi,
  schemaPacchettoCompilazioni,
  schemaStorico,
  schemaVersioni,
  type DatiCorrezione,
  type EsitoRegistrazione,
  type FiltriStorico,
  type NuovaRegistrazione,
  type RispostaMe,
} from '@haccp/shared';
import {
  infiniteQueryOptions,
  queryOptions,
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { segnaDatiTenuti } from '../accesso.js';
import { coda, senzaRete } from '../offline/coda.js';
import { conCopia, riferimenti } from '../offline/riferimenti.js';
import { api } from './client.js';
import { ErroreApi } from './errori.js';
import { chiaviQuery } from './query.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;

export const chiaveOggi = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'oggi'] as const;

export function queryOggi(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaveOggi(tenantId, sedeId),
    queryFn: ({ signal }) => {
      const percorso = `${base(tenantId, sedeId)}/oggi`;
      return conCopia(percorso, schemaOggi, () => api.get(percorso, schemaOggi, signal));
    },
    // F-095: senza rete si mostra l'ultima copia sul dispositivo.
    networkMode: 'always',
    // Le finestre si aprono e si chiudono con il passare del tempo.
    refetchInterval: 60_000,
  });
}

/** F-037: registrazione salvata sul dispositivo, da inviare alla riconnessione. */
export interface InCoda {
  inCoda: true;
  id: string;
}

/** Autore della sessione corrente, se già letto (la coda resta attribuita a chi registra). */
export function utenteCorrente(queryClient: QueryClient): string | null {
  const me =
    queryClient.getQueryData<RispostaMe | null>(chiaviQuery.sessione) ??
    queryClient.getQueryData<RispostaMe>(chiaviQuery.me);
  return me?.utente.id ?? null;
}

/**
 * `nome`: nome del punto (o funzione dal puntoId), mostrato nella pagina della
 * sincronizzazione se la registrazione va in coda.
 */
export function useRegistra(
  tenantId: string,
  sedeId: string,
  nome: string | ((puntoId: string) => string) = '',
) {
  const queryClient = useQueryClient();
  return useMutation({
    // Anche senza rete si esegue: l'errore di rete manda la registrazione nella coda.
    networkMode: 'always',
    retry: false,
    mutationFn: async (dati: NuovaRegistrazione): Promise<EsitoRegistrazione | InCoda> => {
      try {
        return await api.post(
          `${base(tenantId, sedeId)}/registrazioni`,
          dati,
          schemaEsitoRegistrazione,
        );
      } catch (e) {
        // F-401 (collaudo B-07): sessione scaduta mentre si compilava. Il controllo va nella coda
        // del dispositivo come senza rete (stesso id: nessun doppione) e parte dopo l'accesso;
        // l'errore prosegue, così si torna alla pagina di accesso che lo dice.
        const scaduta = e instanceof ErroreApi && e.stato === 401;
        if (!senzaRete(e) && !scaduta) throw e;
        await coda.aggiungi(tenantId, sedeId, dati, {
          utenteId: utenteCorrente(queryClient),
          nome: typeof nome === 'string' ? nome : nome(dati.puntoId),
        });
        if (scaduta) {
          segnaDatiTenuti();
          throw e;
        }
        return { inCoda: true, id: dati.id };
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: chiaveOggi(tenantId, sedeId) }),
        queryClient.invalidateQueries({ queryKey: chiaveStorico(tenantId, sedeId) }),
      ]),
  });
}

/** F-033: campi, limiti e azioni correttive di un punto da compilare. */
export function queryCompilazione(tenantId: string, sedeId: string, puntoId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'compilazione', puntoId] as const,
    queryFn: async ({ signal }) => {
      try {
        return await api.get(
          `${base(tenantId, sedeId)}/punti-controllo/${encodeURIComponent(puntoId)}/compilazione`,
          schemaCompilazione,
          signal,
        );
      } catch (e) {
        // F-095: senza rete si compila con i dati del pacchetto salvato sul dispositivo.
        if (!senzaRete(e)) throw e;
        const copia = await riferimenti.leggi(
          percorsoPacchetto(tenantId, sedeId),
          schemaPacchettoCompilazioni,
        );
        const c = copia?.dati.compilazioni.find((x) => x.puntoId === puntoId);
        if (!c) throw e;
        return c;
      }
    },
    networkMode: 'always',
  });
}

const percorsoPacchetto = (tenantId: string, sedeId: string) =>
  `${base(tenantId, sedeId)}/compilazioni`;

/** Intervallo di aggiornamento del pacchetto offline (parametro tecnico). */
const AGGIORNA_PACCHETTO_MS = 5 * 60_000;

/**
 * F-095: dati di compilazione di tutti i punti attivi della sede, salvati sul dispositivo a ogni
 * lettura riuscita (con la versione e l'ora), per compilare anche senza rete.
 */
export function queryPacchettoOffline(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'compilazioni'] as const,
    queryFn: async ({ signal }) => {
      const percorso = percorsoPacchetto(tenantId, sedeId);
      try {
        const dati = await api.get(percorso, schemaPacchettoCompilazioni, signal);
        await riferimenti.scrivi(percorso, dati);
        return { ...dati, salvatoIl: new Date().toISOString(), daCopia: false };
      } catch (e) {
        if (!senzaRete(e)) throw e;
        const copia = await riferimenti.leggi(percorso, schemaPacchettoCompilazioni);
        if (!copia) throw e;
        return { ...copia.dati, salvatoIl: copia.salvataIl, daCopia: true };
      }
    },
    networkMode: 'always',
    refetchInterval: AGGIORNA_PACCHETTO_MS,
    staleTime: AGGIORNA_PACCHETTO_MS,
    retry: false,
  });
}

/** F-049: storico della sede con filtri, a pagine (cursore). */
export const chiaveStorico = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'storico'] as const;

export function queryStorico(
  tenantId: string,
  sedeId: string,
  filtri: Omit<FiltriStorico, 'cursore' | 'limite'>,
) {
  return infiniteQueryOptions({
    queryKey: [...chiaveStorico(tenantId, sedeId), filtri] as const,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) => {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(filtri))
        if (v !== undefined && v !== '') q.set(k, String(v));
      if (pageParam) q.set('cursore', pageParam);
      const qs = q.toString();
      return api.get(
        `${base(tenantId, sedeId)}/registrazioni${qs ? `?${qs}` : ''}`,
        schemaStorico,
        signal,
      );
    },
    getNextPageParam: (ultima) => ultima.cursore,
  });
}

/** F-031/F-049: catena delle versioni di una registrazione. */
export function queryVersioni(tenantId: string, registrazioneId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'registrazioni', registrazioneId, 'versioni'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/registrazioni/${encodeURIComponent(registrazioneId)}/versioni`,
        schemaVersioni,
        signal,
      ),
  });
}

export function useCorreggi(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ registrazioneId, ...dati }: DatiCorrezione & { registrazioneId: string }) =>
      api.post(
        `/t/${encodeURIComponent(tenantId)}/registrazioni/${encodeURIComponent(registrazioneId)}/correzioni`,
        dati,
        schemaEsitoRegistrazione,
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'registrazioni'] }),
        queryClient.invalidateQueries({ queryKey: chiaveOggi(tenantId, sedeId) }),
        queryClient.invalidateQueries({ queryKey: chiaveStorico(tenantId, sedeId) }),
      ]),
  });
}
