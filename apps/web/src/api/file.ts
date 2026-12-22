/** Caricamento di un file in due fasi (F-012): URL firmato ⇒ PUT diretto ⇒ conferma del server. */
import {
  schemaCaricamento,
  schemaFile,
  schemaScaricamento,
  TIPI_FILE_AMMESSI,
  TIPI_FILE_SOLO_DOCUMENTI,
  type FileApi,
  type Funzionalita,
  type TipoFile,
} from '@haccp/shared';
import { queryOptions } from '@tanstack/react-query';
import { api, erroreDaRisposta } from './client.js';
import { ErroreApi } from './errori.js';

/**
 * Impronta SHA-256 in esadecimale. Il contenuto passa come `Uint8Array`: un `ArrayBuffer`
 * creato in un altro contesto (jsdom nei test) viene rifiutato da `crypto.subtle.digest` (F-234).
 */
export async function sha256(file: Blob): Promise<string> {
  const impronta = await crypto.subtle.digest('SHA-256', new Uint8Array(await file.arrayBuffer()));
  return [...new Uint8Array(impronta)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Tipi di file che l'api accetta per una funzionalità (stessa regola della rotta
 * `/file/upload-url`): Word solo nell'archivio documenti (F-174). Collaudo M-11: serve per
 * fermare prima dell'invio un file di tipo non ammesso, con il messaggio sul campo.
 */
export function tipiFileAmmessi(funzionalita: Funzionalita): readonly TipoFile[] {
  return funzionalita === 'documenti'
    ? TIPI_FILE_AMMESSI
    : TIPI_FILE_AMMESSI.filter((t) => !TIPI_FILE_SOLO_DOCUMENTI.includes(t));
}

/** Il file ha un tipo accettato dall'api per la funzionalità. */
export function fileAmmesso(file: Blob, funzionalita: Funzionalita): boolean {
  return (tipiFileAmmessi(funzionalita) as readonly string[]).includes(file.type);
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
  // F-400 (collaudo B-17): il motivo mandato dal server (es. file non valido), non uno generico.
  if (!risposta.ok) throw await erroreDaRisposta(risposta);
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
