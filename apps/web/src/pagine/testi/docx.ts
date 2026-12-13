/**
 * F-238: file Word del documento generato nel browser dal contenuto (`documentoDocx` di
 * @haccp/shared). Le immagini si convertono in PNG con un canvas per conoscerne le dimensioni e
 * per accettare anche il WebP; quelle che non si leggono restano fuori dal file (`escluse`).
 */
import {
  documentoDocx,
  fileDelContenuto,
  MIME_DOCX,
  type ContenutoTesto,
  type ImmagineDocx,
} from '@haccp/shared';
import { BASE_API, erroreDaRisposta } from '../../api/client.js';

/** Percorso dell'immagine letta dall'api (F-251). */
export const urlImmagineTesto = (tenantId: string, fileId: string) =>
  `${BASE_API}/t/${encodeURIComponent(tenantId)}/testi/immagini/${encodeURIComponent(fileId)}`;

async function comePng(url: string): Promise<ImmagineDocx> {
  const risposta = await fetch(url, { credentials: 'same-origin' });
  if (!risposta.ok) throw await erroreDaRisposta(risposta);
  const bitmap = await createImageBitmap(await risposta.blob());
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  const blob = await new Promise<Blob | null>((ok) => {
    canvas.toBlob(ok, 'image/png');
  });
  if (!blob) throw new Error('conversione non riuscita');
  return {
    dati: new Uint8Array(await blob.arrayBuffer()),
    tipo: 'png',
    larghezza: bitmap.width,
    altezza: bitmap.height,
  };
}

/** Nome del file Word dal titolo (solo caratteri sicuri). */
export const nomeFileDocx = (titolo: string) =>
  `${
    titolo
      .replace(/[^\p{L}\p{N} _-]+/gu, '')
      .trim()
      .slice(0, 80) || 'documento'
  }.docx`;

export async function fileDocx(
  tenantId: string,
  titolo: string,
  contenuto: ContenutoTesto,
): Promise<{ file: File; escluse: number }> {
  const immagini = new Map<string, ImmagineDocx>();
  let escluse = 0;
  for (const id of fileDelContenuto(contenuto)) {
    try {
      immagini.set(id, await comePng(urlImmagineTesto(tenantId, id)));
    } catch {
      escluse += 1;
    }
  }
  const dati = documentoDocx(titolo, contenuto, immagini);
  const copia = new Uint8Array(dati.length);
  copia.set(dati);
  return { file: new File([copia], nomeFileDocx(titolo), { type: MIME_DOCX }), escluse };
}
