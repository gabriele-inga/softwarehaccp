/** F-277: geometria del giro guidato (funzioni pure, provate in `giro.test.tsx`). */

export interface Misura {
  larghezza: number;
  altezza: number;
}
export interface Riquadro extends Misura {
  x: number;
  y: number;
}

/** Distanza tra la scheda e l'elemento, e margine minimo dal bordo dello schermo (px). */
const MARGINE = 12;
/** Respiro intorno all'elemento evidenziato (px). */
const ARIA = 6;

/** Il rettangolo che contiene tutti quelli dati, con un po' d'aria e mai fuori dallo schermo. */
export function daEvidenziare(riquadri: readonly Riquadro[], vista: Misura): Riquadro | null {
  if (riquadri.length === 0) return null;
  const x1 = Math.max(Math.min(...riquadri.map((r) => r.x)) - ARIA, 2);
  const y1 = Math.max(Math.min(...riquadri.map((r) => r.y)) - ARIA, 2);
  const x2 = Math.min(
    Math.max(...riquadri.map((r) => r.x + r.larghezza)) + ARIA,
    vista.larghezza - 2,
  );
  const y2 = Math.min(Math.max(...riquadri.map((r) => r.y + r.altezza)) + ARIA, vista.altezza - 2);
  if (x2 - x1 < 8 || y2 - y1 < 8) return null;
  return { x: x1, y: y1, larghezza: x2 - x1, altezza: y2 - y1 };
}

const tra = (minimo: number, valore: number, massimo: number) =>
  Math.max(minimo, Math.min(valore, massimo));

/**
 * Dove mettere la scheda con la spiegazione: sotto l'elemento, sopra, a destra o a sinistra, il
 * primo posto in cui entra senza coprirlo. Se l'elemento occupa quasi tutto lo schermo la scheda
 * sta nell'angolo in basso; senza elemento sta al centro.
 */
export function postoScheda(
  elemento: Riquadro | null,
  scheda: Misura,
  vista: Misura,
): { x: number; y: number } {
  const ultimaX = Math.max(vista.larghezza - scheda.larghezza - MARGINE, MARGINE);
  const ultimaY = Math.max(vista.altezza - scheda.altezza - MARGINE, MARGINE);
  if (!elemento) {
    return {
      x: tra(MARGINE, (vista.larghezza - scheda.larghezza) / 2, ultimaX),
      y: tra(MARGINE, (vista.altezza - scheda.altezza) / 2, ultimaY),
    };
  }
  const centroX = tra(MARGINE, elemento.x + elemento.larghezza / 2 - scheda.larghezza / 2, ultimaX);
  const centroY = tra(MARGINE, elemento.y + elemento.altezza / 2 - scheda.altezza / 2, ultimaY);
  const sotto = elemento.y + elemento.altezza + MARGINE;
  const sopra = elemento.y - MARGINE - scheda.altezza;
  const destra = elemento.x + elemento.larghezza + MARGINE;
  const sinistra = elemento.x - MARGINE - scheda.larghezza;
  if (sotto <= ultimaY) return { x: centroX, y: sotto };
  if (sopra >= MARGINE) return { x: centroX, y: sopra };
  if (destra <= ultimaX) return { x: destra, y: centroY };
  if (sinistra >= MARGINE) return { x: sinistra, y: centroY };
  return { x: ultimaX, y: ultimaY };
}
