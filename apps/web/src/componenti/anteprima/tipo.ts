/**
 * F-237: come mostrare un file nel visualizzatore. Il tipo si riconosce dai primi byte del
 * contenuto ("magic bytes", come la conferma del caricamento F-012), non dal nome né dal solo
 * `Content-Type`: un contenuto che non corrisponde non viene mai interpretato. HTML e SVG non
 * sono mai resi come documento (rischio XSS): al massimo testo semplice.
 */
export type TipoAnteprima = 'pdf' | 'immagine' | 'word' | 'testo' | 'zip' | 'nessuna';

export interface Riconoscimento {
  tipo: TipoAnteprima;
  /** Tipo con cui si crea il blob dell'immagine (deciso qui, mai preso dalla risposta). */
  mimeImmagine?: 'image/png' | 'image/jpeg' | 'image/webp';
}

const inizia = (d: Uint8Array, firma: readonly number[], da = 0) =>
  d.length >= da + firma.length && firma.every((b, i) => d[da + i] === b);
const ascii = (testo: string) => [...testo].map((c) => c.charCodeAt(0));

/** Testi semplici ammessi in anteprima (export CSV, JSON dei dati personali, note). */
const TIPI_TESTO = ['text/plain', 'text/csv', 'application/json'];

/** Sequenza di byte presente nei primi `limite` byte? (nomi dei file di uno ZIP). */
function contiene(d: Uint8Array, testo: string): boolean {
  const ago = ascii(testo);
  for (let i = 0; i + ago.length <= d.length; i++) if (inizia(d, ago, i)) return true;
  return false;
}

function eTestoUtf8(d: Uint8Array): boolean {
  if (d.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(d);
    return true;
  } catch {
    return false;
  }
}

/**
 * Tipo di anteprima del contenuto. `contentType` (header della risposta o tipo noto) serve solo
 * per i testi, che non hanno una firma.
 */
export function riconosciTipo(dati: Uint8Array, contentType: string | null): Riconoscimento {
  if (inizia(dati, ascii('%PDF-'))) return { tipo: 'pdf' };
  if (inizia(dati, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { tipo: 'immagine', mimeImmagine: 'image/png' };
  if (inizia(dati, [0xff, 0xd8, 0xff])) return { tipo: 'immagine', mimeImmagine: 'image/jpeg' };
  if (inizia(dati, ascii('RIFF')) && inizia(dati, ascii('WEBP'), 8))
    return { tipo: 'immagine', mimeImmagine: 'image/webp' };
  if (inizia(dati, [0x50, 0x4b, 0x03, 0x04]) || inizia(dati, [0x50, 0x4b, 0x05, 0x06])) {
    // .docx = ZIP con `word/document.xml` (i nomi nella directory centrale non sono compressi).
    return { tipo: contiene(dati, 'word/document.xml') ? 'word' : 'zip' };
  }
  const base = (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  if (TIPI_TESTO.includes(base) && eTestoUtf8(dati)) return { tipo: 'testo' };
  // .doc (OLE), tipi sconosciuti o contenuto diverso da quanto dichiarato.
  return { tipo: 'nessuna' };
}
