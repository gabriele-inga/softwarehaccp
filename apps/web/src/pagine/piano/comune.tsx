/** F-270: pezzi comuni delle schede della pagina del piano. */
import type { PianoHaccp } from '@haccp/shared';
import type { Tono } from '@haccp/ui';
import type { ReactNode } from 'react';
import { AvvisoOk } from '../accesso/comune.js';

/** Ancore delle schede, per l'indice a lato. */
export const ANCORE = {
  sezioni: 'piano-sezioni',
  sezione: (id: string) => `piano-sezione-${id}`,
  prodotti: 'piano-prodotti',
  fasi: 'piano-fasi',
  diagramma: 'piano-diagramma',
  pericoli: 'piano-pericoli',
  puntiCritici: 'piano-punti-critici',
} as const;

type StatoVersione = NonNullable<PianoHaccp['versione']>['stato'];

/** Colore dello stato di una versione, uguale nell'elenco dei piani e nel piano. */
export const TONO_VERSIONE: Record<StatoVersione, Tono> = {
  bozza: 'neutro',
  in_approvazione: 'attenzione',
  approvata: 'successo',
  superata: 'neutro',
  rifiutata: 'critico',
};

/**
 * Conferma del salvataggio dentro la scheda che è cambiata: la pagina del piano è lunga e un
 * avviso in testa resterebbe fuori dalla vista.
 */
export function EsitoScheda({ children }: { children: ReactNode }) {
  return (
    <div className="px-4 pt-3">
      <AvvisoOk>{children}</AvvisoOk>
    </div>
  );
}
