import { classi } from '@haccp/ui';
import { useState, type ReactNode } from 'react';

/** Quota sul massimo, da 0 a 100. */
const quota = (valore: number, massimo: number) => (massimo > 0 ? (valore / massimo) * 100 : 0);

export interface VoceBarra {
  chiave: string;
  valore: number;
  /** La riga che si legge sopra il grafico quando la barra è scelta. */
  lettura: ReactNode;
}

/**
 * Barre verticali nel tempo, una serie sola e quindi un colore solo. Toccando o passando su una
 * barra si legge il suo valore; per tastiera e lettori di schermo chi la usa mette accanto la
 * tabella degli stessi numeri. Misure in percentuale negli attributi SVG: niente `style` (CSP).
 */
export function BarreNelTempo({
  voci,
  massimo,
  testoMassimo,
  inizio,
  fine,
}: {
  voci: readonly VoceBarra[];
  massimo: number;
  testoMassimo: string;
  /** Etichette sotto la prima e l'ultima barra. */
  inizio: string;
  fine: string;
}) {
  const [toccata, setToccata] = useState<string | null>(null);
  const scelta = voci.find((v) => v.chiave === toccata) ?? voci.at(-1);
  return (
    <div aria-hidden="true" data-testid="barre-nel-tempo" className="flex flex-col gap-2">
      <p className="min-h-10 text-sm text-neutro-600 tabular-nums md:min-h-5">{scelta?.lettura}</p>
      <div className="flex flex-col">
        <span className="self-end text-xs text-neutro-600 tabular-nums">{testoMassimo}</span>
        <div
          className="flex h-36 border-t border-b border-t-bordo border-b-bordo-controllo"
          onPointerLeave={() => {
            setToccata(null);
          }}
        >
          {voci.map((v) => (
            <div
              key={v.chiave}
              className="h-full min-w-0 flex-1 px-0.5 lg:px-1.5"
              onPointerEnter={() => {
                setToccata(v.chiave);
              }}
            >
              <svg width="100%" height="100%" className="block overflow-hidden">
                {/* Più alta del riquadro: gli angoli tondi in basso restano fuori. */}
                {v.valore > 0 ? (
                  <rect
                    y={`${String(100 - Math.max(quota(v.valore, massimo), 2))}%`}
                    width="100%"
                    height="110%"
                    rx="4"
                    className={classi(
                      v.chiave === scelta?.chiave ? 'fill-dato-basso' : 'fill-dato-alto',
                    )}
                  />
                ) : null}
              </svg>
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-neutro-600 tabular-nums">
          <span>{inizio}</span>
          <span>{fine}</span>
        </div>
      </div>
    </div>
  );
}

/** Una barra orizzontale accanto a un numero già scritto: fa vedere solo la proporzione. */
export function BarraQuota({ valore, massimo }: { valore: number; massimo: number }) {
  return (
    <svg aria-hidden="true" width="100%" height="8" className="block">
      <rect width="100%" height="8" rx="4" className="fill-neutro-200" />
      <rect
        width={`${String(Math.max(quota(valore, massimo), 1))}%`}
        height="8"
        rx="4"
        className="fill-dato-basso"
      />
    </svg>
  );
}
