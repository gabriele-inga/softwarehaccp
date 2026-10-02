/** F-139: materie prime e lotti. */
import {
  schemaElencoPreparazioni,
  schemaElencoRicette,
  schemaPreparazione,
  schemaRicetta,
  schemaTracciabilita,
  type DatiPreparazione,
  type DatiRicetta,
  schemaDdt,
  schemaElencoDdt,
  schemaElencoLotti,
  schemaElencoMateriePrime,
  schemaMateriaPrima,
  type DatiDdt,
  type DatiMateriaPrima,
  type RigaLotto,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiaveMaterie = (tenantId: string) => ['t', tenantId, 'materie-prime'] as const;
const chiaveLotti = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'lotti'] as const;

export function queryMateriePrime(tenantId: string, tutte = false) {
  return queryOptions({
    queryKey: [...chiaveMaterie(tenantId), tutte] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/materie-prime${tutte ? '?tutte=true' : ''}`,
        schemaElencoMateriePrime,
        signal,
      ),
  });
}

export function useMateriePrime(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaveMaterie(tenantId) });
  return {
    crea: useMutation({
      mutationFn: (d: DatiMateriaPrima) =>
        api.post(`${t(tenantId)}/materie-prime`, d, schemaMateriaPrima),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: Partial<DatiMateriaPrima> & { id: string; attiva?: boolean }) =>
        api.patch(`${t(tenantId)}/materie-prime/${encodeURIComponent(id)}`, d, schemaMateriaPrima),
      onSuccess: aggiorna,
    }),
  };
}

export function queryLotti(tenantId: string, sedeId: string, giacenza: boolean) {
  return queryOptions({
    queryKey: [...chiaveLotti(tenantId, sedeId), giacenza] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/lotti${giacenza ? '?giacenza=true' : ''}`,
        schemaElencoLotti,
        signal,
      ),
  });
}

export function useLotti(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaveLotti(tenantId, sedeId) });
  const base = `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}`;
  return {
    aggiungi: useMutation({
      mutationFn: ({ registrazioneId, righe }: { registrazioneId: string; righe: RigaLotto[] }) =>
        api.post(
          `${base}/registrazioni/${encodeURIComponent(registrazioneId)}/lotti`,
          { righe },
          schemaElencoLotti,
        ),
      onSuccess: aggiorna,
    }),
    esaurito: useMutation({
      mutationFn: ({ id, esaurito }: { id: string; esaurito: boolean }) =>
        api.post(`${base}/lotti/${encodeURIComponent(id)}/esaurito`, { esaurito }),
      onSuccess: aggiorna,
    }),
  };
}

/** F-140: DDT della sede. */
export function queryDdt(
  tenantId: string,
  sedeId: string,
  filtri: Record<string, string | undefined>,
) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filtri)) if (v) q.set(k, v);
  const s = q.toString();
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'ddt', filtri] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/ddt${s ? `?${s}` : ''}`,
        schemaElencoDdt,
        signal,
      ),
  });
}

export function useSalvaDdt(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiDdt) =>
      api.post(`${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/ddt`, d, schemaDdt),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi', sedeId, 'ddt'] }),
  });
}

/** F-142: ricette e preparazioni. */
export function queryRicette(tenantId: string, tutte = false) {
  return queryOptions({
    queryKey: ['t', tenantId, 'ricette', tutte] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/ricette${tutte ? '?tutte=true' : ''}`, schemaElencoRicette, signal),
  });
}

export function useRicette(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'ricette'] });
  return {
    crea: useMutation({
      mutationFn: (d: DatiRicetta) => api.post(`${t(tenantId)}/ricette`, d, schemaRicetta),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: Partial<DatiRicetta> & { id: string; attiva?: boolean }) =>
        api.patch(`${t(tenantId)}/ricette/${encodeURIComponent(id)}`, d, schemaRicetta),
      onSuccess: aggiorna,
    }),
  };
}

export function queryPreparazioni(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'preparazioni'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/preparazioni`,
        schemaElencoPreparazioni,
        signal,
      ),
  });
}

export function useNuovaPreparazione(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiPreparazione) =>
      api.post(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/preparazioni`,
        d,
        schemaPreparazione,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['t', tenantId, 'sedi', sedeId, 'preparazioni'] }),
  });
}

/** F-143: ricerca di lotti (per codice) e preparazioni (per lotto interno o nome) della sede. */
export function queryCercaLotti(tenantId: string, sedeId: string, codice: string) {
  return queryOptions({
    queryKey: [...chiaveLotti(tenantId, sedeId), 'cerca', codice] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/lotti?codice=${encodeURIComponent(codice)}`,
        schemaElencoLotti,
        signal,
      ),
  });
}

export function queryCercaPreparazioni(tenantId: string, sedeId: string, cerca: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'preparazioni', 'cerca', cerca] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/preparazioni?cerca=${encodeURIComponent(cerca)}`,
        schemaElencoPreparazioni,
        signal,
      ),
  });
}

export type OrigineTracciabilita = 'lotti' | 'preparazioni';

export const percorsoTracciabilita = (
  tenantId: string,
  sedeId: string,
  origine: OrigineTracciabilita,
  id: string,
) =>
  `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/${origine}/${encodeURIComponent(id)}/tracciabilita`;

export function queryTracciabilita(
  tenantId: string,
  sedeId: string,
  origine: OrigineTracciabilita,
  id: string,
) {
  return queryOptions({
    queryKey: ['t', tenantId, 'sedi', sedeId, 'tracciabilita', origine, id] as const,
    queryFn: ({ signal }) =>
      api.get(percorsoTracciabilita(tenantId, sedeId, origine, id), schemaTracciabilita, signal),
  });
}
