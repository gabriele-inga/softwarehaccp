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
  azzurro: 'bg-(image:--luce-azzurro)',
  acciaio: 'bg-(image:--luce-acciaio)',
  ambra: 'bg-(image:--luce-ambra)',
  rosso: 'bg-(image:--luce-rosso)',
} as const;

export interface ProprietaIconaSfondo {
  colore?: ColoreRiquadro;
  /** L'icona (lucide, a tratto). È decorativa: il significato sta nel testo della card. */
  children: ReactNode;
  /** Posizione e misura del disegno (es. `top-1/2 right-3 size-20 -translate-y-1/2`): la luce lo segue. */
  className?: string;
}

/**
 * F-270: icona grande in trasparenza sullo sfondo di una card, con dietro una luce sfocata del suo
 * colore: la stessa idea delle luci del banner di benvenuto, un po' più marcata. Non occupa posto:
 * il testo le passa sopra. La card che la contiene è `relative isolate`.
 */
export function IconaSfondo({ colore = 'azzurro', children, className }: ProprietaIconaSfondo) {
  return (
    <span
      aria-hidden="true"
      data-colore={colore}
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
    >
      <span
        className={classi('absolute block', COLORI[colore], className)}
      >
        <span className={classi('absolute -inset-[70%]', LUCI[colore])} />
        <span className="relative block size-full opacity-55 [&>svg]:size-full [&>svg]:stroke-[1.4]">
          {children}
        </span>
      </span>
    </span>
  );
}
