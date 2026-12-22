/** F-050…F-052: non conformità e gravità. */
import {
  schemaDettaglioNc,
  schemaElencoGravita,
  schemaElencoNc,
  schemaNc,
  type ModificaGravita,
  type ModificaNc,
  type NuovaNc,
  type TransizioneNc,
  type VerificaNc,
  schemaVerificaFirma,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';
import { caricaFile } from './file.js';
import { riduciFoto } from './foto.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
export const chiaviNc = {
  gravita: (tenantId: string) => ['t', tenantId, 'gravita-nc'] as const,
  tutte: (tenantId: string) => ['t', tenantId, 'nc'] as const,
};

export function queryGravita(tenantId: string) {
  return queryOptions({
    queryKey: chiaviNc.gravita(tenantId),
    queryFn: ({ signal }) => api.get(`${t(tenantId)}/gravita-nc`, schemaElencoGravita, signal),
  });
}

export function useSalvaGravita(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: ModificaGravita) =>
      api.put(`${t(tenantId)}/gravita-nc`, dati, schemaElencoGravita),
    onSuccess: (dati) => {
      queryClient.setQueryData(chiaviNc.gravita(tenantId), dati);
    },
  });
}

export interface FiltriNc {
  stato?: string;
  gravita?: string;
  dal?: string;
  al?: string;
}

export function queryElencoNc(tenantId: string, sedeId: string, filtri: FiltriNc) {
  return queryOptions({
    queryKey: [...chiaviNc.tutte(tenantId), 'sede', sedeId, filtri] as const,
    queryFn: ({ signal }) => {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(filtri)) if (v) q.set(k, String(v));
      const qs = q.toString();
      return api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/nc${qs ? `?${qs}` : ''}`,
        schemaElencoNc,
        signal,
      );
    },
  });
}

export function queryNc(tenantId: string, ncId: string) {
  return queryOptions({
    queryKey: [...chiaviNc.tutte(tenantId), ncId] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}`, schemaDettaglioNc, signal),
  });
}

function useAggiornaNc(tenantId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: chiaviNc.tutte(tenantId) });
}

export function useApriNc(tenantId: string, sedeId: string) {
  const aggiorna = useAggiornaNc(tenantId);
  return useMutation({
    mutationFn: (dati: NuovaNc) =>
      api.post(`${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/nc`, dati, schemaNc),
    onSuccess: aggiorna,
  });
}

export function useModificaNc(tenantId: string, ncId: string) {
  const aggiorna = useAggiornaNc(tenantId);
  return useMutation({
    mutationFn: (dati: ModificaNc) =>
      api.patch(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}`, dati, schemaNc),
    onSuccess: aggiorna,
  });
}

export function useTransizioneNc(tenantId: string, ncId: string) {
  const aggiorna = useAggiornaNc(tenantId);
  return useMutation({
    mutationFn: (dati: TransizioneNc) =>
      api.post(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}/transizioni`, dati, schemaNc),
    onSuccess: aggiorna,
    // F-401: rifiutata perché la NC è cambiata altrove ⇒ si mostra subito lo stato vero.
    onError: aggiorna,
  });
}

/** F-054: commento e allegato; la risposta è il dettaglio aggiornato. */
export function useCommentoNc(tenantId: string, ncId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: { testo: string; chiave: string }) =>
      api.post(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}/commenti`, dati, schemaDettaglioNc),
    onSuccess: (d) => {
      queryClient.setQueryData(queryNc(tenantId, ncId).queryKey, d);
    },
  });
}

export function useAllegatoNc(tenantId: string, ncId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const caricato = await caricaFile(tenantId, await riduciFoto(file), {
        funzionalita: 'nc',
        sedeId,
      });
      return api.post(
        `${t(tenantId)}/nc/${encodeURIComponent(ncId)}/allegati`,
        { fileId: caricato.id },
        schemaDettaglioNc,
      );
    },
    onSuccess: (d) => {
      queryClient.setQueryData(queryNc(tenantId, ncId).queryKey, d);
    },
  });
}

/** F-053: verifica di efficacia (non efficace ⇒ torna in trattamento). */
export function useVerificaNc(tenantId: string, ncId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: VerificaNc) =>
      api.post(`${t(tenantId)}/nc/${encodeURIComponent(ncId)}/verifica`, dati, schemaNc),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaviNc.tutte(tenantId) }),
  });
}

/** F-053: la firma di chiusura corrisponde ancora al contenuto della NC? */
export function queryVerificaFirma(tenantId: string, firmaId: string) {
  return queryOptions({
    queryKey: [...chiaviNc.tutte(tenantId), 'firma', firmaId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/firme/${encodeURIComponent(firmaId)}/verifica`,
        schemaVerificaFirma,
        signal,
      ),
  });
}
