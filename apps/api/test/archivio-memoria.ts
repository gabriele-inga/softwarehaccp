/**
 * Archivio file in memoria per i test dell'api (F-012): stesso contratto di `archivioS3`, con
 * URL "firmati" (HMAC, scadenza) che si usano con `carica`/`scarica` al posto del browser.
 * L'adattatore S3 vero ha i suoi test contro un server S3 finto (`archivio.test.ts`).
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ArchivioFile } from '../src/file/archivio.js';

interface Firmato {
  op: 'put' | 'get';
  chiave: string;
  scade: number;
  extra: string;
}

export interface ArchivioMemoria extends ArchivioFile {
  oggetti: Map<string, Buffer>;
  /** Simula il PUT del browser: rifiuta URL scaduti o manomessi e header diversi. */
  carica(url: string, headers: Record<string, string>, dati: Buffer): void;
  /** Simula il GET del browser. */
  scarica(url: string): { dati: Buffer; disposizione: string; mime: string };
  /** F-015: `true` simula lo storage non raggiungibile per `/ready`. */
  guasto: boolean;
}

export function archivioMemoria(): ArchivioMemoria {
  const chiaveHmac = randomBytes(32);
  const oggetti = new Map<string, Buffer>();
  const firma = (f: Firmato) =>
    createHmac('sha256', chiaveHmac)
      .update(JSON.stringify([f.op, f.chiave, f.scade, f.extra]))
      .digest('base64url');

  function crea(f: Firmato): string {
    const p = new URLSearchParams({ ...f, scade: String(f.scade), firma: firma(f) });
    return `memoria://archivio?${p.toString()}`;
  }

  function verifica(url: string, op: Firmato['op']): Firmato {
    const p = new URL(url).searchParams;
    const f: Firmato = {
      op: p.get('op') as Firmato['op'],
      chiave: p.get('chiave') ?? '',
      scade: Number(p.get('scade')),
      extra: p.get('extra') ?? '',
    };
    const attesa = Buffer.from(firma(f));
    const data = Buffer.from(p.get('firma') ?? '');
    if (attesa.length !== data.length || !timingSafeEqual(attesa, data)) {
      throw new Error('firma non valida');
    }
    if (f.op !== op) throw new Error('operazione non consentita');
    if (Date.now() > f.scade) throw new Error('URL scaduto');
    return f;
  }

  return {
    oggetti,
    urlCaricamento(chiave, { mime, scadenzaSecondi }) {
      const url = crea({
        op: 'put',
        chiave,
        scade: Date.now() + scadenzaSecondi * 1000,
        extra: mime,
      });
      return Promise.resolve({ url, headers: { 'content-type': mime } });
    },
    urlScaricamento(chiave, { nome, mime, scadenzaSecondi }) {
      return Promise.resolve(
        crea({
          op: 'get',
          chiave,
          scade: Date.now() + scadenzaSecondi * 1000,
          extra: JSON.stringify([nome, mime]),
        }),
      );
    },
    leggi(chiave, massimoByte) {
      const dati = oggetti.get(chiave);
      return Promise.resolve(dati ? dati.subarray(0, massimoByte + 1) : null);
    },
    elimina(chiave) {
      oggetti.delete(chiave);
      return Promise.resolve();
    },
    guasto: false,
    verifica() {
      return this.guasto
        ? Promise.reject(new Error('storage non raggiungibile'))
        : Promise.resolve();
    },
    carica(url, headers, dati) {
      const f = verifica(url, 'put');
      if (headers['content-type'] !== f.extra)
        throw new Error('content-type diverso da quello firmato');
      oggetti.set(f.chiave, dati);
    },
    scarica(url) {
      const f = verifica(url, 'get');
      const dati = oggetti.get(f.chiave);
      if (!dati) throw new Error('oggetto assente');
      const [nome, mime] = JSON.parse(f.extra) as [string, string];
      return { dati, disposizione: nome, mime };
    },
  };
}
