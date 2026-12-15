import type { Ricetta } from '@haccp/shared';
import { Link } from '@tanstack/react-router';
import { FileText, Refrigerator, Tag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Azione } from '../../componenti/elenco/azioni.js';

/**
 * F-270: le pagine di una ricetta (etichetta, scheda prodotto, etichetta interna), uguali nel menu
 * della riga e nel pannello della ricetta. I semilavorati hanno solo l'etichetta interna.
 */
export function useCollegamentiRicetta(tenantId: string) {
  const { t } = useTranslation('ricette');
  return (r: Pick<Ricetta, 'id' | 'tipo'>): Azione[] => {
    const params = { tenantId, ricettaId: r.id };
    return [
      ...(r.tipo === 'prodotto'
        ? [
            {
              id: 'etichetta',
              Icona: Tag,
              etichetta: t('etichetta'),
              spiegazione: t('spiegazioni.etichetta'),
              collegamento: (
                <Link to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta" params={params} />
              ),
            },
            {
              id: 'scheda',
              Icona: FileText,
              etichetta: t('schedaProdotto'),
              spiegazione: t('spiegazioni.scheda'),
              collegamento: (
                <Link to="/t/$tenantId/impostazioni/ricette/$ricettaId/scheda" params={params} />
              ),
            },
          ]
        : []),
      {
        id: 'interna',
        Icona: Refrigerator,
        etichetta: t('etichettaInterna'),
        spiegazione: t('spiegazioni.interna'),
        collegamento: (
          <Link
            to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta-interna"
            params={params}
          />
        ),
      },
    ];
  };
}
