/** F-055: archivio documenti e categorie. */
import {
  schemaCategoriaDocumento,
  schemaDettaglioDocumento,
  schemaDocumento,
  schemaElencoCategorie,
  schemaElencoDocumenti,
  schemaElencoScadenze,
  schemaVersioneDocumento,
  type NuovaVersioneDocumento,
  type DatiCategoria,
  type EsitoVersione,
  type FiltriDocumenti,
  type NuovoDocumento,
} from '@haccp/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './client.js';
import { caricaFile } from './file.js';

const t = (tenantId: string) => `/t/${encodeURIComponent(tenantId)}`;
const chiave = (tenantId: string) => ['t', tenantId, 'documenti'] as const;

export function queryCategorie(tenantId: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'categorie'] as const,
    queryFn: ({ signal }) =>
      api.get(`${t(tenantId)}/categorie-documento`, schemaElencoCategorie, signal),
  });
}

export function queryDocumenti(tenantId: string, filtri: FiltriDocumenti) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'elenco', filtri] as const,
    queryFn: ({ signal }) => {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(filtri)) if (v) q.set(k, String(v));
      const qs = q.toString();
      return api.get(
        `${t(tenantId)}/documenti${qs ? `?${qs}` : ''}`,
        schemaElencoDocumenti,
        signal,
      );
    },
  });
}

export function queryDocumento(tenantId: string, id: string) {
  return queryOptions({
    queryKey: [...chiave(tenantId), id] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/documenti/${encodeURIComponent(id)}`,
        schemaDettaglioDocumento,
        signal,
      ),
  });
}

function useAggiorna(tenantId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: chiave(tenantId) });
}

export function useNuovoDocumento(tenantId: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: async ({ file, ...dati }: Omit<NuovoDocumento, 'fileId'> & { file: File }) => {
      const caricato = await caricaFile(tenantId, file, {
        funzionalita: 'documenti',
        sedeId: dati.sedeId,
      });
      return api.post(
        `${t(tenantId)}/documenti`,
        { ...dati, fileId: caricato.id },
        schemaDocumento,
      );
    },
    onSuccess: aggiorna,
  });
}

/** F-056: nuova versione (file caricato nella sede del documento). */
export function useNuovaVersione(tenantId: string, id: string, sedeId: string | null) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: async ({
      file,
      ...dati
    }: Omit<NuovaVersioneDocumento, 'fileId'> & { file: File }) => {
      const caricato = await caricaFile(tenantId, file, { funzionalita: 'documenti', sedeId });
      return api.post(
        `${t(tenantId)}/documenti/${encodeURIComponent(id)}/versioni`,
        { ...dati, fileId: caricato.id },
        schemaVersioneDocumento,
      );
    },
    onSuccess: aggiorna,
  });
}

/** F-058: approva o rifiuta una bozza con la firma già apposta. */
export function useEsitoVersione(tenantId: string, id: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: ({ versioneId, ...dati }: EsitoVersione & { versioneId: string }) =>
      api.post(
        `${t(tenantId)}/documenti/${encodeURIComponent(id)}/versioni/${encodeURIComponent(versioneId)}/esito`,
        dati,
        schemaVersioneDocumento,
      ),
    onSuccess: aggiorna,
  });
}

export function useModificaDocumento(tenantId: string, id: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: (dati: { stato?: 'attivo' | 'archiviato'; scadenza?: string | null }) =>
      api.patch(`${t(tenantId)}/documenti/${encodeURIComponent(id)}`, dati, schemaDocumento),
    onSuccess: aggiorna,
  });
}

export function useSalvaCategoria(tenantId: string) {
  const aggiorna = useAggiorna(tenantId);
  return useMutation({
    mutationFn: ({ id, ...dati }: DatiCategoria & { id?: string }) =>
      id
        ? api.patch(
            `${t(tenantId)}/categorie-documento/${encodeURIComponent(id)}`,
            dati,
            schemaCategoriaDocumento,
          )
        : api.post(`${t(tenantId)}/categorie-documento`, dati, schemaCategoriaDocumento),
    onSuccess: aggiorna,
  });
}

/** F-057: scadenze in arrivo o passate (sede corrente e aziendali). */
export function queryScadenze(tenantId: string, sedeId: string | undefined) {
  return queryOptions({
    queryKey: [...chiave(tenantId), 'scadenze', sedeId ?? ''] as const,
    queryFn: ({ signal }) =>
      api.get(
        `${t(tenantId)}/scadenze${sedeId ? `?sede=${encodeURIComponent(sedeId)}` : ''}`,
        schemaElencoScadenze,
        signal,
      ),
  });
}
