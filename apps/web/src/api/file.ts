/** Caricamento di un file in due fasi (F-012): URL firmato ⇒ PUT diretto ⇒ conferma del server. */
import {
  schemaCaricamento,
  schemaFile,
  schemaScaricamento,
  type FileApi,
  type Funzionalita,
} from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from './client.js';
import { ErroreApi } from './errori.js';

/**
 * Impronta SHA-256 in esadecimale. Il contenuto passa come `Uint8Array`: un `ArrayBuffer`
 * creato in un altro contesto (jsdom nei test) viene rifiutato da `crypto.subtle.digest` (F-234).
 */
export async function sha256(file: Blob): Promise<string> {
  const impronta = await crypto.subtle.digest('SHA-256', new Uint8Array(await file.arrayBuffer()));
  return [...new Uint8Array(impronta)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function caricaFile(
  tenantId: string,
  file: File,
  opzioni: { funzionalita: Funzionalita; sedeId: string | null },
): Promise<FileApi> {
  const t = encodeURIComponent(tenantId);
  const { fileId, url, headers } = await api.post(
    `/t/${t}/file/upload-url`,
    {
      nome: file.name,
      mime: file.type,
      dimensione: file.size,
      sha256: await sha256(file),
      ...opzioni,
    },
    schemaCaricamento,
  );
  let risposta: Response;
  try {
    risposta = await fetch(url, { method: 'PUT', headers, body: file });
  } catch {
    throw new ErroreApi(0, 'RETE', 'Caricamento non riuscito');
  }
  if (!risposta.ok) throw new ErroreApi(risposta.status, 'CARICAMENTO', 'Caricamento non riuscito');
  return api.post(`/t/${t}/file/${fileId}/conferma`, undefined, schemaFile);
}

/** URL firmato (5 minuti) per mostrare o scaricare un file: rinnovato prima della scadenza. */
export function queryUrlFile(tenantId: string, fileId: string) {
  return queryOptions({
    queryKey: ['t', tenantId, 'file', fileId, 'url'] as const,
    queryFn: ({ signal }) =>
      api.get(
        `/t/${encodeURIComponent(tenantId)}/file/${encodeURIComponent(fileId)}/download`,
        schemaScaricamento,
        signal,
      ),
    staleTime: 4 * 60_000,
  });
}

/**
 * F-237: URL firmato chiesto solo quando serve. `anteprima`: il visualizzatore legge il
 * contenuto (evento `anteprima` nell'audit, solo file verificati dall'antivirus); `scarica`: il
 * browser scarica il file (`Content-Disposition: attachment`, evento `scarica`).
 */
export async function urlFile(
  tenantId: string,
  fileId: string,
  scopo: 'anteprima' | 'scarica',
): Promise<string> {
  const percorso = `/t/${encodeURIComponent(tenantId)}/file/${encodeURIComponent(fileId)}/download`;
  const { url } = await api.get(
    scopo === 'anteprima' ? `${percorso}?scopo=anteprima` : percorso,
    schemaScaricamento,
  );
  return url;
}
