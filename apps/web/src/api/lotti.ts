/** F-139: materie prime e lotti. */
import {
  schemaElencoPreparazioni,
  schemaPreparazione,
  schemaTracciabilita,
  type DatiPreparazione,
  schemaDdt,
  schemaElencoDdt,
  schemaElencoLotti,
  schemaElencoMateriePrime,
  schemaMateriaPrima,
  schemaElencoScorte,
  schemaScortaMateria,
  schemaEtichettaLotto,
  schemaSchedaLotto,
  type RichiestaEtichettaLotto,
  type DatiDdt,
  type DatiMateriaPrima,
  type DatiScortaMinima,
  type RigaLotto,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiaveMaterie = (tenantId: string) => ['t', tenantId, 'materie-prime'] as const;
const chiaveLotti = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'lotti'] as const;
/** F-241 */
const chiaveScorte = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'scorte-minime'] as const;

/** F-283: indirizzo del CSV dell'anagrafica delle materie prime. */
export const urlCsvMateriePrime = (tenantId: string) =>
  `/api/v1/t/${encodeURIComponent(tenantId)}/materie-prime/anagrafica.csv`;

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
  const aggiorna = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chiaveMaterie(tenantId) }),
      // F-241: nome e stato della materia compaiono nelle scorte minime delle sedi.
      queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[1] === tenantId && q.queryKey[4] === 'scorte-minime',
      }),
    ]);
  return {
    crea: useMutation({
      // F-412: `id` deciso dal client, uguale nei nuovi tentativi.
      mutationFn: (d: DatiMateriaPrima & { id?: string }) =>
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
  const aggiorna = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: chiaveLotti(tenantId, sedeId) }),
      queryClient.invalidateQueries({ queryKey: chiaveScorte(tenantId, sedeId) }),
    ]);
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

/** F-241: scorte minime della sede con la giacenza. */

export function queryScorte(tenantId: string, sedeId: string, sottoScorta = false) {
  return queryOptions({
    queryKey: [...chiaveScorte(tenantId, sedeId), sottoScorta] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/scorte-minime${sottoScorta ? '?sottoScorta=true' : ''}`,
        schemaElencoScorte,
        signal,
      ),
  });
}

export function useScorte(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () =>
    queryClient.invalidateQueries({ queryKey: chiaveScorte(tenantId, sedeId) });
  const base = `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/scorte-minime`;
  return {
    salva: useMutation({
      mutationFn: ({ materiaPrimaId, ...d }: DatiScortaMinima & { materiaPrimaId: string }) =>
        api.put(`${base}/${encodeURIComponent(materiaPrimaId)}`, d, schemaScortaMateria),
      onSuccess: aggiorna,
    }),
    togli: useMutation({
      mutationFn: (materiaPrimaId: string) =>
        api.delete(`${base}/${encodeURIComponent(materiaPrimaId)}`),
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

/** F-142: le ricette sono in `ricette.ts` (corsia B, F-300); qui per le preparazioni. */
export { queryRicette } from './ricette.js';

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

/** F-242: scheda del lotto (aperta anche dal QR dell'etichetta). */
export function querySchedaLotto(tenantId: string, sedeId: string, lottoId: string) {
  return queryOptions({
    queryKey: [...chiaveLotti(tenantId, sedeId), 'scheda', lottoId] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/lotti/${encodeURIComponent(lottoId)}`,
        schemaSchedaLotto,
        signal,
      ),
  });
}

/** F-242: registra la stampa (o ristampa) dell'etichetta del lotto, poi si stampa dal browser. */
export function useStampaEtichettaLotto(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lottoId, ...d }: RichiestaEtichettaLotto & { lottoId: string }) =>
      api.post(
        `${t(tenantId)}/sedi/${encodeURIComponent(sedeId)}/lotti/${encodeURIComponent(lottoId)}/etichetta`,
        d,
        schemaEtichettaLotto,
      ),
    onSuccess: (_e, { lottoId }) =>
      queryClient.invalidateQueries({
        queryKey: [...chiaveLotti(tenantId, sedeId), 'scheda', lottoId],
      }),
  });
}
