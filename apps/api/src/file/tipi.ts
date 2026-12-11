/**
 * Riconoscimento del tipo dai primi byte del contenuto ("magic bytes", F-012): il MIME
 * dichiarato dal client non basta, un file rinominato non passa.
 */
import type { TipoFile } from '@haccp/shared';

const inizia = (dati: Buffer, firma: readonly number[], da = 0) =>
  dati.length >= da + firma.length && firma.every((b, i) => dati[da + i] === b);

const ascii = (testo: string) => [...testo].map((c) => c.charCodeAt(0));

const FIRME: Record<TipoFile, (dati: Buffer) => boolean> = {
  'application/pdf': (d) => inizia(d, ascii('%PDF-')),
  'image/jpeg': (d) => inizia(d, [0xff, 0xd8, 0xff]),
  'image/png': (d) => inizia(d, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/webp': (d) => inizia(d, ascii('RIFF')) && inizia(d, ascii('WEBP'), 8),
  // F-174: .docx è uno ZIP con la cartella `word/`; .doc è un file composto OLE.
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': (d) =>
    inizia(d, [0x50, 0x4b, 0x03, 0x04]) && d.includes('word/', 0, 'latin1'),
  'application/msword': (d) => inizia(d, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
};

/** Il contenuto corrisponde al tipo dichiarato? */
export function contenutoDelTipo(dati: Buffer, tipo: TipoFile): boolean {
  return FIRME[tipo](dati);
}
