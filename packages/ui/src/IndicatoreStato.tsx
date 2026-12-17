import type { ReactNode } from 'react';
import { classi } from './classi.js';

export type Stato = 'ok' | 'attenzione' | 'critico' | 'neutro';

// Simboli di docs/07: lo stato non è mai affidato al solo colore.
const ASPETTO: Record<Stato, { simbolo: string; classi: string }> = {
  ok: { simbolo: '✓', classi: 'bg-stato-ok-sfondo text-stato-ok' },
  attenzione: { simbolo: '!', classi: 'bg-stato-attenzione-sfondo text-stato-attenzione' },
  critico: { simbolo: '✕', classi: 'bg-stato-critico-sfondo text-stato-critico' },
  // F-274: nessuna valutazione, quindi nessun colore di stato.
  neutro: { simbolo: '–', classi: 'bg-tono-neutro-sfondo text-tono-neutro' },
};

export interface ProprietaIndicatoreStato {
  stato: Stato;
  /** Testo dello stato (obbligatorio: colore e simbolo da soli non bastano). */
  children: ReactNode;
  className?: string;
}

export function IndicatoreStato({ stato, children, className }: ProprietaIndicatoreStato) {
  const aspetto = ASPETTO[stato];
  return (
    <span
      data-stato={stato}
      className={classi(
        'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap',
        aspetto.classi,
        className,
      )}
    >
      <span aria-hidden="true">{aspetto.simbolo}</span>
      <span>{children}</span>
    </span>
  );
}
