import type { ReactNode } from 'react';
import { classi } from './classi.js';
import type { ColoreRiquadro } from './RiquadroIcona.js';

/** Stesso significato dei colori di `RiquadroIcona`: dicono di che cosa si parla, non come sta. */
const COLORI = {
  azzurro: 'text-accento-scuro',
  acciaio: 'text-primario-scuro',
  ambra: 'text-tono-attenzione',
  rosso: 'text-tono-critico',
} as const;
const LUCI = {
  azzurro: '[--luce:var(--luce-azzurro)]',
  acciaio: '[--luce:var(--luce-acciaio)]',
  ambra: '[--luce:var(--luce-ambra)]',
  rosso: '[--luce:var(--luce-rosso)]',
} as const;

export interface ProprietaIconaSfondo {
  colore?: ColoreRiquadro;
  /** L'icona (lucide, a tratto). È decorativa: il significato sta nel testo della card. */
  children: ReactNode;
  /** Posizione e misura del disegno (es. `top-1/2 right-3 size-20 -translate-y-1/2`). */
  className?: string;
}

/**
 * F-270: icona grande in trasparenza sullo sfondo di una card, con una luce tenue del suo colore
 * che entra dal lato destro e svanisce in orizzontale. Non occupa posto: il testo le passa sopra. La card che la contiene è `relative isolate`.
 */
export function IconaSfondo({ colore = 'azzurro', children, className }: ProprietaIconaSfondo) {
  return (
    <span
      aria-hidden="true"
      data-colore={colore}
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
    >
      <span
        className={classi('luce-lato absolute inset-y-0 right-0 w-4/5 max-w-96', LUCI[colore])}
      />
      <span className={classi('absolute block', COLORI[colore], className)}>
        <span className="block size-full opacity-55 [&>svg]:size-full [&>svg]:stroke-[1.4]">
          {children}
        </span>
      </span>
    </span>
  );
}
