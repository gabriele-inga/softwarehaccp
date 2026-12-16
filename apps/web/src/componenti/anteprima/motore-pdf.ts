/**
 * F-237: PDF disegnati con pdf.js (Mozilla) su canvas, una pagina sotto l'altra. Caricato solo
 * all'apertura di un PDF (import dinamico, chunk separato e fuori dalla precache della PWA).
 * Scelto al posto del visualizzatore del browser in un iframe: Safari su iOS e Chrome su Android
 * non mostrano i PDF incorporati (li scaricano o mostrano un pulsante), e un iframe richiederebbe
 * di aprire la CSP (`frame-src`/`object-src`). Il worker è servito dalla stessa origine
 * (`worker-src 'self'`); niente `eval`, niente wasm (i rari PDF con immagini JPEG 2000 mostrano
 * la pagina senza quelle immagini: si possono sempre scaricare).
 */
// Build "legacy": con i polyfill (core-js) per i browser non recentissimi (Safari iOS, Chrome
// di qualche versione fa); la build moderna usa API del 2026 (es. `Map.getOrInsertComputed`).
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Misura } from './zoom.js';

let worker: Worker | null = null;
function assicuraWorker(): void {
  if (worker) return;
  worker = new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), {
    type: 'module',
  });
  GlobalWorkerOptions.workerPort = worker;
}

/** Punti tipografici del PDF in px CSS: al 100% la pagina ha la sua dimensione reale. */
const PX_PER_PUNTO = 96 / 72;
/** Pixel al massimo per canvas: oltre, alcuni browser (Safari su iPhone) non disegnano nulla. */
const MAX_PIXEL = 16_000_000;

export interface DocumentoPdf {
  pagine: number;
  /** Dimensione reale della pagina `numero` (da 1) in px CSS. */
  misura(numero: number): Promise<Misura>;
  /** Disegna la pagina `numero` alla `scala` data (1 = dimensione reale). */
  disegna(numero: number, canvas: HTMLCanvasElement, scala: number): Promise<void>;
  chiudi(): Promise<void>;
}

export async function apriPdf(dati: Uint8Array): Promise<DocumentoPdf> {
  assicuraWorker();
  const caricamento = getDocument({ data: dati });
  const doc = await caricamento.promise;
  // Un disegno in corso per pagina: il successivo (altro zoom) annulla il precedente.
  const inCorso = new Map<number, { cancel(): void }>();
  return {
    pagine: doc.numPages,
    async misura(numero) {
      const { width, height } = (await doc.getPage(numero)).getViewport({ scale: PX_PER_PUNTO });
      return { larghezza: width, altezza: height };
    },
    async disegna(numero, canvas, scala) {
      const pagina = await doc.getPage(numero);
      const css = pagina.getViewport({ scale: PX_PER_PUNTO * scala });
      // Nitido sugli schermi ad alta densità, con un tetto per la memoria degli smartphone.
      const densita = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(MAX_PIXEL / (css.width * css.height)),
      );
      const viewport = pagina.getViewport({ scale: PX_PER_PUNTO * scala * densita });
      // Si disegna a parte e si copia alla fine: cambiando zoom la pagina non lampeggia.
      const bozza = document.createElement('canvas');
      bozza.width = Math.max(1, Math.floor(viewport.width));
      bozza.height = Math.max(1, Math.floor(viewport.height));
      inCorso.get(numero)?.cancel();
      const compito = pagina.render({ canvas: bozza, viewport });
      inCorso.set(numero, compito);
      try {
        await compito.promise;
      } finally {
        if (inCorso.get(numero) === compito) inCorso.delete(numero);
      }
      canvas.width = bozza.width;
      canvas.height = bozza.height;
      canvas.getContext('2d')?.drawImage(bozza, 0, 0);
    },
    async chiudi() {
      for (const compito of inCorso.values()) compito.cancel();
      await caricamento.destroy();
    },
  };
}
