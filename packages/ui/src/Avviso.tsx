import type { ReactNode } from 'react';
import { classi } from './classi.js';

export type TonoAvviso = 'info' | 'attenzione' | 'critico' | 'successo';

// Come IndicatoreStato: il significato non è mai affidato al solo colore.
const ASPETTO: Record<TonoAvviso, { simbolo: string; classi: string }> = {
  info: { simbolo: 'i', classi: 'bg-tono-info-sfondo text-tono-info' },
  attenzione: { simbolo: '!', classi: 'bg-tono-attenzione-sfondo text-tono-attenzione' },
  critico: { simbolo: '✕', classi: 'bg-tono-critico-sfondo text-tono-critico' },
  successo: { simbolo: '✓', classi: 'bg-tono-successo-sfondo text-tono-successo' },
};

export interface ProprietaAvviso {
  tono?: TonoAvviso;
  children: ReactNode;
  /** `alert` per errori da annunciare subito, `status` per esiti; senza: testo statico. */
  role?: 'alert' | 'status';
  className?: string;
}

/** Riquadro di messaggio colorato con simbolo e testo (limiti, esempi, errori, esiti). */
export function Avviso({ tono = 'info', children, role, className }: ProprietaAvviso) {
  const aspetto = ASPETTO[tono];
  return (
    <div
      role={role}
      data-tono={tono}
      className={classi(
        'flex items-start gap-2 rounded-lg px-3 py-2 text-sm font-medium',
        aspetto.classi,
        className,
      )}
    >
      <span aria-hidden="true" className="font-bold">
        {aspetto.simbolo}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
