/** F-060: piano HACCP (piani, sezioni della bozza). */
import {
  schemaDettaglioPiano,
  schemaFase,
  schemaMatriceSalvata,
  schemaPericolo,
  schemaPuntoCritico,
  type DatiFase,
  type DatiPuntoCritico,
  type DatiPericolo,
  type MatriceRischio,
  schemaElencoPianiHaccp,
  schemaPianoHaccp,
  schemaSezionePiano,
  type ModificaSezione,
  type NuovoPiano,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'piani'] as const;

export function queryPiani(tenantId: string) {
  return queryOptions({
    queryKey: chiave(tenantId),
    queryFn: ({ signal }) => api.get(`${t(tenantId)}/piani`, schemaElencoPianiHaccp, signal),
  });
}

export function queryPiano(tenantId: string, pianoId: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), pianoId] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/piani/${encodeURIComponent(pianoId)}`, schemaDettaglioPiano, signal),
  });
}

export function useNuovoPiano(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dati: NuovoPiano) => api.post(`${t(tenantId)}/piani`, dati, schemaPianoHaccp),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) }),
  });
}

/** Operazioni sulle sezioni della bozza (modifica, nuova, elimina, ordine). */
export function useSezioni(tenantId: string, versioneId: string) {
  const queryClient = useQueryClient();
  const base = `${t(tenantId)}/versioni/${encodeURIComponent(versioneId)}/sezioni`;
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    modifica: useMutation({
      mutationFn: ({ id, ...dati }: ModificaSezione & { id: string }) =>
        api.patch(`${base}/${encodeURIComponent(id)}`, dati, schemaSezionePiano),
      onSuccess: aggiorna,
    }),
    nuova: useMutation({
      mutationFn: (titolo: string) => api.post(base, { titolo }, schemaSezionePiano),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
    ordina: useMutation({
      mutationFn: (ordine: string[]) =>
        api.put(`${base}/ordine`, { ordine }, z.object({ sezioni: z.array(schemaSezionePiano) })),
      onSuccess: aggiorna,
    }),
  };
}

/** F-061: fasi di processo e diagramma della bozza. */
export function useFasi(tenantId: string, versioneId: string) {
  const queryClient = useQueryClient();
  const base = `${t(tenantId)}/versioni/${encodeURIComponent(versioneId)}`;
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    salva: useMutation({
      mutationFn: ({ id, ...dati }: DatiFase & { id?: string }) =>
        id
          ? api.patch(`${base}/fasi/${encodeURIComponent(id)}`, dati, schemaFase)
          : api.post(`${base}/fasi`, dati, schemaFase),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base}/fasi/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
    ordina: useMutation({
      mutationFn: (ordine: string[]) =>
        api.put(`${base}/fasi/ordine`, { ordine }, z.object({ fasi: z.array(schemaFase) })),
      onSuccess: aggiorna,
    }),
    diagramma: useMutation({
      mutationFn: (fileId: string | null) =>
        api.put(`${base}/diagramma`, { fileId }, z.object({ fileId: z.uuid().nullable() })),
      onSuccess: aggiorna,
    }),
  };
}

/** F-062: matrice del rischio del tenant. */
export function queryMatrice(tenantId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'matrice-rischio'] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/matrice-rischio`, schemaMatriceSalvata, signal),
  });
}

export function useSalvaMatrice(tenantId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (m: MatriceRischio) =>
      api.put(`${t(tenantId)}/matrice-rischio`, m, schemaMatriceSalvata),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] }),
  });
}

/** F-062: pericoli della bozza. */
export function usePericoli(tenantId: string, versioneId: string) {
  const queryClient = useQueryClient();
  const base = `${t(tenantId)}/versioni/${encodeURIComponent(versioneId)}/pericoli`;
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    nuovo: useMutation({
      mutationFn: (dati: DatiPericolo) => api.post(base, dati, schemaPericolo),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...dati }: DatiPericolo & { id: string }) =>
        api.patch(`${base}/${encodeURIComponent(id)}`, dati, schemaPericolo),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
  };
}

/** F-063: punti critici della bozza. */
export function usePuntiCritici(tenantId: string, versioneId: string) {
  const queryClient = useQueryClient();
  const base = `${t(tenantId)}/versioni/${encodeURIComponent(versioneId)}/punti-critici`;
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    salva: useMutation({
      mutationFn: ({ id, ...dati }: DatiPuntoCritico & { id?: string }) =>
        id
          ? api.patch(`${base}/${encodeURIComponent(id)}`, dati, schemaPuntoCritico)
          : api.post(base, dati, schemaPuntoCritico),
      onSuccess: aggiorna,
    }),
    elimina: useMutation({
      mutationFn: (id: string) => api.delete(`${base}/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
  };
}
