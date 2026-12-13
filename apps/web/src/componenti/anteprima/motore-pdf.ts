/**
 * F-237: PDF disegnati con pdf.js (Mozilla) su un canvas, pagina per pagina. Caricato solo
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

let worker: Worker | null = null;
function assicuraWorker(): void {
  if (worker) return;
  worker = new Worker(new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url), {
    type: 'module',
  });
  GlobalWorkerOptions.workerPort = worker;
}

export interface DocumentoPdf {
  pagine: number;
  /** Disegna la pagina `numero` (da 1) larga `larghezza` px CSS; restituisce l'altezza CSS. */
  disegna(numero: number, canvas: HTMLCanvasElement, larghezza: number): Promise<number>;
  chiudi(): Promise<void>;
}

export async function apriPdf(dati: Uint8Array): Promise<DocumentoPdf> {
  assicuraWorker();
  const caricamento = getDocument({ data: dati });
  const doc = await caricamento.promise;
  let inCorso: { cancel(): void } | null = null;
  return {
    pagine: doc.numPages,
    async disegna(numero, canvas, larghezza) {
      inCorso?.cancel();
      const pagina = await doc.getPage(numero);
      const base = pagina.getViewport({ scale: 1 });
      const scala = larghezza / base.width;
      // Nitido sugli schermi ad alta densità, con un tetto per la memoria degli smartphone.
      const densita = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = pagina.getViewport({ scale: scala * densita });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${String(Math.floor(viewport.width / densita))}px`;
      canvas.style.height = `${String(Math.floor(viewport.height / densita))}px`;
      const compito = pagina.render({ canvas, viewport });
      inCorso = compito;
      try {
        await compito.promise;
      } finally {
        if (inCorso === compito) inCorso = null;
      }
      return viewport.height / densita;
    },
    async chiudi() {
      inCorso?.cancel();
      await caricamento.destroy();
    },
  };
}
