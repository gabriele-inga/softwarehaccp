/**
 * F-270: zoom dell'anteprima dei file, come nei programmi di scrittura. La scala 1 (100%) è la
 * dimensione reale della pagina; si parte da lì, o più piccolo se la pagina non ci sta in
 * larghezza. Parametri tecnici, non normativi.
 */
export const PERCENTO_MIN = 25;
export const PERCENTO_MAX = 400;
/** Percentuali dei pulsanti «Riduci» e «Ingrandisci». */
export const PASSI_ZOOM = [25, 33, 50, 67, 75, 90, 100, 125, 150, 175, 200, 250, 300, 400] as const;
/** Percentuali dell'elenco. */
export const VOCI_ZOOM = [50, 75, 90, 100, 125, 150, 200, 300] as const;
/** Un'etichetta o un biglietto si apre ingrandito, fino a questa larghezza e al doppio al massimo. */
const LARGHEZZA_COMODA = 560;

export interface Misura {
  larghezza: number;
  altezza: number;
}

/** `iniziale`: la vista di apertura; un numero è una percentuale scelta dall'utente. */
export type Zoom = 'iniziale' | 'larghezza' | 'pagina' | number;

const limita = (p: number) => Math.min(PERCENTO_MAX, Math.max(PERCENTO_MIN, Math.floor(p)));

/**
 * Percentuale da mostrare. `pagina` è la misura reale (assente per i testi, che vanno a capo da
 * soli), `area` lo spazio visibile (0 se non ancora misurato). `intera`: all'apertura si vede tutto
 * (immagini), altrimenti basta la larghezza (documenti, che si scorrono).
 */
export function percentoZoom(
  zoom: Zoom,
  pagina: Misura | null,
  area: Misura,
  intera = false,
): number {
  if (typeof zoom === 'number') return limita(zoom);
  if (!pagina || pagina.larghezza <= 0 || pagina.altezza <= 0 || area.larghezza <= 0) return 100;
  const larghezza = (area.larghezza / pagina.larghezza) * 100;
  const tutta = area.altezza > 0 ? (area.altezza / pagina.altezza) * 100 : larghezza;
  if (zoom === 'larghezza') return limita(larghezza);
  if (zoom === 'pagina') return limita(Math.min(larghezza, tutta));
  if (intera) return limita(Math.min(larghezza, tutta, 100));
  const comodo = Math.min(200, Math.max(100, (LARGHEZZA_COMODA / pagina.larghezza) * 100));
  return limita(Math.min(larghezza, comodo));
}

/** Il passo successivo più grande (`1`) o più piccolo (`-1`) di quello attuale. */
export function passoZoom(percento: number, verso: 1 | -1): number {
  return verso === 1
    ? (PASSI_ZOOM.find((p) => p > percento) ?? PERCENTO_MAX)
    : (PASSI_ZOOM.findLast((p) => p < percento) ?? PERCENTO_MIN);
}

/** Zoom con Ctrl e rotella o con due dita sul touchpad: proporzionale al gesto, mai a scatti. */
export function zoomRotella(percento: number, deltaY: number): number {
  const spinta = Math.min(25, Math.max(-25, deltaY));
  const nuovo = percento * Math.exp(-spinta * 0.008);
  return Math.min(PERCENTO_MAX, Math.max(PERCENTO_MIN, Math.round(nuovo)));
}
