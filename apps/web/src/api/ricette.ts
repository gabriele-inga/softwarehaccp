/** Ricette e prodotti (F-142, esteso da F-300, corsia B). */
import {
  schemaDettaglioRicetta,
  schemaElencoRicette,
  schemaNutrizioneRicetta,
  schemaRicetta,
  schemaSchedaProdotto,
  type DatiComposizione,
  type DatiRicetta,
  type DatiSchedaProdotto,
  type ModificaRicetta,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'ricette'] as const;

export function queryRicette(tenantId: string, tutte = false) {
  return queryOptions({
    queryKey: [...chiave(tenantId), tutte] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/ricette${tutte ? '?tutte=true' : ''}`, schemaElencoRicette, signal),
  });
}

export function queryRicetta(tenantId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'dettaglio', id] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/ricette/${encodeURIComponent(id)}`, schemaDettaglioRicetta, signal),
  });
}

/** F-302: valori nutrizionali calcolati dagli ingredienti. */
export function queryNutrizione(tenantId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'nutrizione', id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/nutrizione`,
        schemaNutrizioneRicetta,
        signal,
      ),
  });
}

export function useRicette(tenantId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
  return {
    crea: useMutation({
      // F-412: `id` deciso dal client, uguale nei nuovi tentativi (nessun «Esiste già»).
      mutationFn: (d: DatiRicetta & { id?: string }) =>
        api.post(`${t(tenantId)}/ricette`, d, schemaRicetta),
      onSuccess: aggiorna,
    }),
    modifica: useMutation({
      mutationFn: ({ id, ...d }: ModificaRicetta & { id: string }) =>
        api.patch(`${t(tenantId)}/ricette/${encodeURIComponent(id)}`, d, schemaRicetta),
      onSuccess: aggiorna,
    }),
    componi: useMutation({
      mutationFn: ({ id, ...d }: DatiComposizione & { id: string }) =>
        api.put(
          `${t(tenantId)}/ricette/${encodeURIComponent(id)}/composizione`,
          d,
          schemaDettaglioRicetta,
        ),
      onSuccess: aggiorna,
    }),
  };
}

/** F-322: scheda del prodotto finito (sotto la chiave delle ricette: dipende dalla composizione). */
export function querySchedaProdotto(tenantId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'scheda-prodotto', id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/scheda-prodotto`,
        schemaSchedaProdotto,
        signal,
      ),
  });
}

export function useSalvaSchedaProdotto(tenantId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (d: DatiSchedaProdotto) =>
      api.put(
        `${t(tenantId)}/ricette/${encodeURIComponent(id)}/scheda-prodotto`,
        d,
        schemaSchedaProdotto,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: [...chiave(tenantId), 'scheda-prodotto', id] }),
  });
}
