import type { ReactNode } from 'react';
import { classi } from './classi.js';

/**
 * Il colore dice **di che cosa si parla**, non come sta (lo stato lo danno `IndicatoreStato` e
 * `Badge`): azzurro per le funzioni principali e i controlli, acciaio per informazioni, magazzino
 * e calendario, ambra per scadenze e cose da guardare, rosso per non conformità ed emergenza
 * (linee guida §6). Solo token: i quattro colori cambiano con il tema.
 */
const COLORI = {
  azzurro: 'bg-accento-tenue text-accento-scuro',
  acciaio: 'bg-primario-tenue text-primario-scuro',
  ambra: 'bg-tono-attenzione-sfondo/55 text-tono-attenzione',
  rosso: 'bg-tono-critico-sfondo/70 text-tono-critico',
} as const;

const DIMENSIONI = {
  piccolo: 'size-8 rounded-[0.625rem] [&>svg]:size-4',
  normale: 'size-9.5 rounded-md [&>svg]:size-[1.1875rem]',
  grande: 'size-11 rounded-md [&>svg]:size-[1.375rem]',
} as const;

export type ColoreRiquadro = keyof typeof COLORI;

export interface ProprietaRiquadroIcona {
  colore?: ColoreRiquadro;
  /** 32 px negli elenchi, 38 px negli indicatori, 44 px nelle card. */
  dimensione?: keyof typeof DIMENSIONI;
  /** L'icona (lucide, a tratto). È decorativa: il significato sta nel testo accanto. */
  children: ReactNode;
  className?: string;
}

/** F-262: quadrato arrotondato con fondo tenue, luce in alto e icona nello stesso colore. */
export function RiquadroIcona({
  colore = 'azzurro',
  dimensione = 'normale',
  children,
  className,
}: ProprietaRiquadroIcona) {
  return (
    <span
      aria-hidden="true"
      data-colore={colore}
      className={classi(
        'flex shrink-0 items-center justify-center shadow-[inset_0_1px_0_0_var(--ombra-pulsante-luce)]',
        COLORI[colore],
        DIMENSIONI[dimensione],
        className,
      )}
    >
      {children}
    </span>
  );
}
