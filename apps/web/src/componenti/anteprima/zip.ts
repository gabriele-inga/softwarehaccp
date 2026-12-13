/**
 * F-237: elenco dei file contenuti in uno ZIP (pacchetti ed export completi), letto dalla
 * directory centrale senza decomprimere nulla. Contenuto non valido o ZIP64 ⇒ `null` (il
 * visualizzatore mostra solo i metadati e il pulsante "Scarica").
 */
export interface VoceZip {
  nome: string;
  /** Dimensione non compressa in byte. */
  dimensione: number;
  cartella: boolean;
}

const FINE_DIRECTORY = 0x06054b50;
const VOCE_DIRECTORY = 0x02014b50;

export function elencoZip(buffer: ArrayBuffer): VoceZip[] | null {
  const v = new DataView(buffer);
  const n = buffer.byteLength;
  // Il record finale sta negli ultimi 22 byte + commento (al massimo 65 535).
  let fine = -1;
  for (let i = n - 22; i >= Math.max(0, n - 22 - 0xffff); i--) {
    if (v.getUint32(i, true) === FINE_DIRECTORY) {
      fine = i;
      break;
    }
  }
  if (fine < 0) return null;
  const totale = v.getUint16(fine + 10, true);
  const inizio = v.getUint32(fine + 16, true);
  if (totale === 0xffff || inizio === 0xffffffff || inizio > fine) return null;

  const utf8 = new TextDecoder('utf-8');
  const latin1 = new TextDecoder('latin1');
  const voci: VoceZip[] = [];
  let p = inizio;
  for (let k = 0; k < totale; k++) {
    if (p + 46 > fine || v.getUint32(p, true) !== VOCE_DIRECTORY) return null;
    const flag = v.getUint16(p + 8, true);
    const dimensione = v.getUint32(p + 24, true);
    const lunghezzaNome = v.getUint16(p + 28, true);
    const extra = v.getUint16(p + 30, true);
    const commento = v.getUint16(p + 32, true);
    if (p + 46 + lunghezzaNome > fine) return null;
    const byteNome = new Uint8Array(buffer, p + 46, lunghezzaNome);
    // Bit 11: nome in UTF-8; altrimenti codifica storica (approssimata con latin1).
    const nome = (flag & 0x800 ? utf8 : latin1).decode(byteNome);
    voci.push({ nome, dimensione, cartella: nome.endsWith('/') });
    p += 46 + lunghezzaNome + extra + commento;
  }
  return voci;
}
