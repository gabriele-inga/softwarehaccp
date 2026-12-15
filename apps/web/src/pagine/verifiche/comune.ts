/** F-098: pezzi comuni dell'elenco e del dettaglio degli audit interni. */
import type { VerificaInterna } from '@haccp/shared';
import type { Tono } from '@haccp/ui';

/** Colore dell'etichetta di stato, uguale nell'elenco e nel dettaglio. */
export const TONO_VERIFICA: Record<VerificaInterna['stato'], Tono> = {
  pianificata: 'info',
  completata: 'successo',
  annullata: 'neutro',
};
