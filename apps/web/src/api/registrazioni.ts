/** F-032/F-033: schermata "Oggi" e invio delle registrazioni (aggiorna "Oggi" senza ricaricare). */
import {
  schemaCompilazione,
  schemaEsitoRegistrazione,
  schemaOggi,
  schemaStorico,
  schemaVersioni,
  type DatiCorrezione,
  type EsitoRegistrazione,
  type FiltriStorico,
  type NuovaRegistrazione,
} from '@haccp/shared';
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { coda, senzaRete } from '../offline/coda.js';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;

export const chiaveOggi = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'oggi'] as const;

export function queryOggi(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiaveOggi(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(`${base(tenantId, sedeId)}/oggi`, schemaOggi, signal),
    // Le finestre si aprono e si chiudono con il passare del tempo.
    refetchInterval: 60_000,
  });
}

/** F-037: registrazione salvata sul dispositivo, da inviare alla riconnessione. */
export interface InCoda {
  inCoda: true;
  id: string;
}

export function useRegistra(tenantId: string, sedeId: string) {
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
        if (!senzaRete(e)) throw e;
        await coda.aggiungi(tenantId, sedeId, dati);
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
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/punti-controllo/${encodeURIComponent(puntoId)}/compilazione`,
        schemaCompilazione,
        signal,
      ),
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
