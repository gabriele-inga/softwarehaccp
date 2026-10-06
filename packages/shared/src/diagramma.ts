/**
 * Diagramma di flusso delle fasi (F-096): disposizione dei nodi (posizione salvata oppure
 * calcolata per livelli dal grafo dei predecessori) e frecce. Usato dall'editor web e dal PDF.
 */
import { z } from 'zod';

export const NODO = { larghezza: 200, altezza: 64 } as const;
const MARGINE = 24;
const PASSO_X = NODO.larghezza + 40;
const PASSO_Y = NODO.altezza + 56;
/** Area massima del disegno (le posizioni si limitano qui). */
export const AREA_DIAGRAMMA = { larghezza: 4000, altezza: 4000 } as const;

export const schemaPosizione = z.object({
  x: z.number().int().min(0).max(AREA_DIAGRAMMA.larghezza),
  y: z.number().int().min(0).max(AREA_DIAGRAMMA.altezza),
});
export type Posizione = z.infer<typeof schemaPosizione>;

export interface NodoIngresso {
  id: string;
  precedenti: readonly string[];
  posizione?: Posizione | null | undefined;
}

export interface Disposizione {
  nodi: { id: string; x: number; y: number }[];
  archi: { da: string; a: string }[];
  larghezza: number;
  altezza: number;
}

/**
 * Livello di ogni nodo = percorso più lungo dalle fasi iniziali (i cicli, già vietati, non
 * bloccano: un nodo si visita una volta sola).
 */
function livelli(nodi: readonly NodoIngresso[]): Map<string, number> {
  const per = new Map(nodi.map((n) => [n.id, n]));
  const livello = new Map<string, number>();
  const visita = (id: string, pila: Set<string>): number => {
    const noto = livello.get(id);
    if (noto !== undefined) return noto;
    if (pila.has(id)) return 0;
    pila.add(id);
    const n = per.get(id);
    const l = n
      ? Math.max(-1, ...n.precedenti.filter((p) => per.has(p)).map((p) => visita(p, pila))) + 1
      : 0;
    pila.delete(id);
    livello.set(id, l);
    return l;
  };
  for (const n of nodi) visita(n.id, new Set());
  return livello;
}

/** Disposizione dall'alto in basso; l'ordine dei nodi decide la posizione nella riga. */
export function disponiDiagramma(nodi: readonly NodoIngresso[]): Disposizione {
  const livello = livelli(nodi);
  const perRiga = new Map<number, number>();
  const disposti = nodi.map((n) => {
    if (n.posizione) return { id: n.id, x: n.posizione.x, y: n.posizione.y };
    const l = livello.get(n.id) ?? 0;
    const colonna = perRiga.get(l) ?? 0;
    perRiga.set(l, colonna + 1);
    return { id: n.id, x: MARGINE + colonna * PASSO_X, y: MARGINE + l * PASSO_Y };
  });
  const ids = new Set(nodi.map((n) => n.id));
  const archi = nodi.flatMap((n) =>
    n.precedenti.filter((p) => ids.has(p)).map((p) => ({ da: p, a: n.id })),
  );
  return {
    nodi: disposti,
    archi,
    larghezza: Math.max(NODO.larghezza, ...disposti.map((n) => n.x + NODO.larghezza)) + MARGINE,
    altezza: Math.max(NODO.altezza, ...disposti.map((n) => n.y + NODO.altezza)) + MARGINE,
  };
}

/**
 * Punti di una freccia tra due nodi: dal bordo del primo al bordo del secondo, lungo la retta
 * tra i centri (per disegnarla in SVG con la punta sul secondo).
 */
export function puntiFreccia(
  da: { x: number; y: number },
  a: { x: number; y: number },
): { x1: number; y1: number; x2: number; y2: number } {
  const cx1 = da.x + NODO.larghezza / 2;
  const cy1 = da.y + NODO.altezza / 2;
  const cx2 = a.x + NODO.larghezza / 2;
  const cy2 = a.y + NODO.altezza / 2;
  const dx = cx2 - cx1;
  const dy = cy2 - cy1;
  // Distanza dal centro al bordo del rettangolo lungo la direzione (dx, dy).
  const bordo = (ax: number, ay: number) => {
    if (ax === 0 && ay === 0) return 0;
    const tx = ax === 0 ? Infinity : NODO.larghezza / 2 / Math.abs(ax);
    const ty = ay === 0 ? Infinity : NODO.altezza / 2 / Math.abs(ay);
    return Math.min(tx, ty);
  };
  const t = bordo(dx, dy);
  return {
    x1: Math.round(cx1 + dx * t),
    y1: Math.round(cy1 + dy * t),
    x2: Math.round(cx2 - dx * t),
    y2: Math.round(cy2 - dy * t),
  };
}
