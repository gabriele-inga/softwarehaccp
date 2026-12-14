/** F-233: cultura della sicurezza alimentare della sede (evidenze, comunicazioni, segnalazioni). */
import {
  schemaComunicazione,
  schemaEvidenzaCultura,
  schemaImpostazioniCultura,
  schemaPaginaCultura,
  schemaSegnalazione,
  schemaSezionePiano,
  type DatiComunicazione,
  type DatiEvidenzaCultura,
  type DatiSegnalazione,
  type GestioneSegnalazione,
  type ImpostazioniCultura,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/cultura`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'cultura'] as const;

export function queryCultura(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaPaginaCultura, signal),
  });
}

/** Mutazioni della pagina: ognuna ricarica la pagina della sede (e, se serve, NC e piani). */
export function useCultura(tenantId: string, sedeId: string) {
  const queryClient = useQueryClient();
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: ['t', tenantId] });
  const b = base(tenantId, sedeId);
  return {
    impostazioni: useMutation({
      mutationFn: (d: ImpostazioniCultura) =>
        api.put(`${b}/impostazioni`, d, schemaImpostazioniCultura),
      onSuccess: aggiorna,
    }),
    nuovaEvidenza: useMutation({
      mutationFn: (d: DatiEvidenzaCultura) => api.post(`${b}/evidenze`, d, schemaEvidenzaCultura),
      onSuccess: aggiorna,
    }),
    eliminaEvidenza: useMutation({
      mutationFn: (id: string) => api.delete(`${b}/evidenze/${encodeURIComponent(id)}`),
      onSuccess: aggiorna,
    }),
    nuovaComunicazione: useMutation({
      mutationFn: (d: DatiComunicazione) => api.post(`${b}/comunicazioni`, d, schemaComunicazione),
      onSuccess: aggiorna,
    }),
    presaVisione: useMutation({
      mutationFn: (id: string) =>
        api.post(
          `${b}/comunicazioni/${encodeURIComponent(id)}/presa-visione`,
          undefined,
          schemaComunicazione,
        ),
      onSuccess: aggiorna,
    }),
    nuovaSegnalazione: useMutation({
      mutationFn: (d: DatiSegnalazione) => api.post(`${b}/segnalazioni`, d, schemaSegnalazione),
      onSuccess: aggiorna,
    }),
    gestisciSegnalazione: useMutation({
      mutationFn: ({ id, ...d }: GestioneSegnalazione & { id: string }) =>
        api.post(`${b}/segnalazioni/${encodeURIComponent(id)}/gestione`, d, schemaSegnalazione),
      onSuccess: aggiorna,
    }),
    sezionePiano: useMutation({
      mutationFn: (versioneId: string) =>
        api.post(
          `/t/${encodeURIComponent(tenantId)}/versioni/${encodeURIComponent(versioneId)}/sezione-cultura`,
          undefined,
          schemaSezionePiano,
        ),
      onSuccess: aggiorna,
    }),
  };
}
