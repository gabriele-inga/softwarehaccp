import type { PuntoControllo } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

/** Indicatori di un punto: configurato/incompleto, valori di esempio, disattivato. */
export function StatoPunto({ punto }: { punto: PuntoControllo }) {
  const { t } = useTranslation('punti');
  return (
    <span className="flex flex-wrap gap-1">
      {punto.configurato ? (
        <IndicatoreStato stato="ok">{t('configurato')}</IndicatoreStato>
      ) : (
        <IndicatoreStato stato="attenzione">{t('incompleto')}</IndicatoreStato>
      )}
      {punto.valoriEsempio ? (
        <IndicatoreStato stato="attenzione" className="whitespace-normal">
          {t('esempio')}
        </IndicatoreStato>
      ) : null}
      {punto.attivo ? null : <IndicatoreStato stato="critico">{t('disattivato')}</IndicatoreStato>}
    </span>
  );
}
