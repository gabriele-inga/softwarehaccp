import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { classi } from './classi.js';

export type Tono = 'successo' | 'attenzione' | 'critico' | 'info' | 'neutro';

export const variantiBadge = cva(
  'inline-flex max-w-full items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
  {
    variants: {
      tono: {
        successo: 'bg-tono-successo-sfondo text-tono-successo',
        attenzione: 'bg-tono-attenzione-sfondo text-tono-attenzione',
        critico: 'bg-tono-critico-sfondo text-tono-critico',
        info: 'bg-tono-info-sfondo text-tono-info',
        neutro: 'bg-tono-neutro-sfondo text-tono-neutro',
      },
    },
    defaultVariants: { tono: 'neutro' },
  },
);

export interface ProprietaBadge {
  tono?: Tono;
  /** Testo del badge (obbligatorio: il colore da solo non basta). */
  children: ReactNode;
  /** Icona facoltativa prima del testo (decorativa: il significato sta nel testo). */
  icona?: ReactNode;
  className?: string;
}

/**
 * Etichetta colorata per categorie e conteggi (es. "Bozza", "3 in scadenza").
 * Per gli stati HACCP (ok / attenzione / fuori limite) usare `IndicatoreStato`, che ha il simbolo.
 */
export function Badge({ tono, children, icona, className }: ProprietaBadge) {
  return (
    <span data-tono={tono ?? 'neutro'} className={classi(variantiBadge({ tono }), className)}>
      {icona ? (
        <span aria-hidden="true" className="inline-flex shrink-0">
          {icona}
        </span>
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  );
}
