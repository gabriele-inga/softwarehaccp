import { Pulsante } from '@haccp/ui';
import { useId, useState } from 'react';
import type { SecondoFattore } from '../api/schemi.js';
import { it } from '../i18n/it.js';

/** Margine bianco intorno al QR, in moduli (lo standard ne chiede 4). */
const MARGINE = 4;

/** Il tracciato SVG dei moduli scuri: un quadratino per modulo, righe unite in un solo `path`. */
export function tracciatoQr(matrice: SecondoFattore['matrice']): string {
  const pezzi: string[] = [];
  matrice.forEach((riga, y) => {
    let inizio = -1;
    for (let x = 0; x <= riga.length; x++) {
      const scuro = x < riga.length && riga[x] === true;
      if (scuro && inizio < 0) inizio = x;
      if (!scuro && inizio >= 0) {
        pezzi.push(
          `M${String(inizio)} ${String(y)}h${String(x - inizio)}v1h-${String(x - inizio)}z`,
        );
        inizio = -1;
      }
    }
  });
  return pezzi.join('');
}

/**
 * Il QR del secondo fattore, disegnato in SVG dalla matrice che manda il servizio (niente
 * immagini `data:`, §6.3). Sta su «carta» chiara anche nel tema scuro (`tema-chiaro`), perché lo
 * legge un'altra macchina. La chiave da scrivere a mano si passa solo in attivazione e compare
 * solo dopo un clic (decisione della revisione di sicurezza).
 */
export function CodiceQr({
  matrice,
  chiave,
}: {
  matrice: SecondoFattore['matrice'];
  chiave?: string;
}) {
  const [chiaveVisibile, setChiaveVisibile] = useState(false);
  const idChiave = useId();
  const lato = matrice.length + MARGINE * 2;
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="tema-chiaro rounded-md bg-superficie p-2 shadow-[inset_0_0_0_1px_var(--color-bordo)]">
        <svg
          role="img"
          aria-label={it.qr.etichetta}
          viewBox={`${String(-MARGINE)} ${String(-MARGINE)} ${String(lato)} ${String(lato)}`}
          shapeRendering="crispEdges"
          className="size-48 fill-neutro-900"
        >
          <path d={tracciatoQr(matrice)} />
        </svg>
      </div>
      {chiave ? (
        <div className="flex w-full flex-col items-center gap-2">
          <Pulsante
            variante="fantasma"
            aria-expanded={chiaveVisibile}
            aria-controls={idChiave}
            onClick={() => {
              setChiaveVisibile((v) => !v);
            }}
            className="h-auto py-2 text-center text-sm whitespace-normal"
          >
            {chiaveVisibile ? it.qr.nascondiChiave : it.qr.mostraChiave}
          </Pulsante>
          <div id={idChiave} className="w-full">
            {chiaveVisibile ? (
              <div className="flex flex-col gap-2">
                <p className="text-center text-sm text-neutro-600">{it.qr.istruzioniChiave}</p>
                <p
                  aria-label={it.qr.chiave}
                  className="rounded-md bg-superficie p-3 text-center font-mono text-sm font-semibold shadow-[inset_0_0_0_1px_var(--color-bordo)] select-all"
                >
                  {/* Gruppi di quattro: si copia a mano senza perdere il segno. */}
                  {chiave.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ')}
                </p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
