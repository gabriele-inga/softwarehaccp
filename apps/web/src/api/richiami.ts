/** F-244: registro di simulazioni, ritiri e richiami della sede. */
import {
  schemaDettaglioRichiamo,
  schemaElencoRichiami,
  type ChiusuraRichiamo,
  type DatiRichiamo,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';

const base = (tenantId: string, sedeId: string) =>
  `/t/${encodeURIComponent(tenantId)}/sedi/${encodeURIComponent(sedeId)}/richiami`;
const chiave = (tenantId: string, sedeId: string) =>
  ['t', tenantId, 'sedi', sedeId, 'richiami'] as const;

export function queryRichiami(tenantId: string, sedeId: string) {
  return queryOptions({
    queryKey: chiave(tenantId, sedeId),
    queryFn: ({ signal }) => api.get(base(tenantId, sedeId), schemaElencoRichiami, signal),
  });
}

export function queryRichiamo(tenantId: string, sedeId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId, sedeId), id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${base(tenantId, sedeId)}/${encodeURIComponent(id)}`,
        schemaDettaglioRichiamo,
        signal,
      ),
  });
}

export function useRichiami(tenantId: string, sedeId: string) {
  const qc = useQueryClient();
  const aggiorna = () =>
    Promise.all(
      ['richiami', 'tracciabilita', 'lotti', 'lotti-produzione'].map((k) =>
        qc.invalidateQueries({ queryKey: ['t', tenantId, 'sedi', sedeId, k] }),
      ),
    );
  const apri = useMutation({
    mutationFn: (d: DatiRichiamo) => api.post(base(tenantId, sedeId), d, schemaDettaglioRichiamo),
    onSuccess: aggiorna,
  });
  const chiudi = useMutation({
    mutationFn: ({ id, ...d }: ChiusuraRichiamo & { id: string }) =>
      api.post(
        `${base(tenantId, sedeId)}/${encodeURIComponent(id)}/chiusura`,
        d,
        schemaDettaglioRichiamo,
      ),
    onSuccess: aggiorna,
  });
  return { apri, chiudi };
}
