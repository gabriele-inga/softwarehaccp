import type { ReactNode } from 'react';
import { classi } from './classi.js';

export interface ProprietaSegmenti<V extends string> {
  /** Nome del gruppo per i lettori di schermo (es. «Periodo»). */
  etichetta: string;
  opzioni: readonly { valore: V; etichetta: ReactNode }[];
  valore: V;
  onCambia: (valore: V) => void;
  className?: string;
}

/**
 * F-262: schede a segmenti (linee guida §7.4) per scegliere una vista tra poche: Oggi · 7 giorni ·
 * 30 giorni. Un gruppo di pulsanti con `aria-pressed`: il segmento scelto è una pastiglia chiara
 * sul fondo tenue. Su telefono i segmenti sono alti 48 px e si dividono lo spazio che avanza: non
 * la larghezza in parti uguali, che farebbe uscire il testo da quelli più lunghi.
 */
export function Segmenti<V extends string>({
  etichetta,
  opzioni,
  valore,
  onCambia,
  className,
}: ProprietaSegmenti<V>) {
  return (
    <div
      role="group"
      aria-label={etichetta}
      className={classi('flex gap-0.5 rounded-md bg-primario/10 p-[0.1875rem]', className)}
    >
      {opzioni.map((o) => {
        const scelto = o.valore === valore;
        return (
          <button
            key={o.valore}
            type="button"
            aria-pressed={scelto}
            onClick={() => {
              onCambia(o.valore);
            }}
            className={classi(
              'min-h-tocco min-w-tocco shrink-0 grow rounded-[0.5625rem] px-3 text-sm font-semibold whitespace-nowrap transition-colors duration-150 ease-uscita focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento md:min-h-8',
              scelto
                ? 'bg-superficie text-neutro-900 shadow-voce-attiva'
                : 'text-neutro-700 hover:bg-superficie/50 hover:text-neutro-900',
            )}
          >
            {o.etichetta}
          </button>
        );
      })}
    </div>
  );
}
