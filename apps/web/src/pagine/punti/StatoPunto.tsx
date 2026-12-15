import type { PuntoControllo } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

/** Indicatori di un punto: configurato/incompleto, valori di esempio, disattivato. */
export function StatoPunto({
  punto,
  breve = false,
}: {
  punto: PuntoControllo;
  /** Nelle tabelle: «Valori di esempio» su una riga; chi li definisce lo dice l'avviso in pagina. */
  breve?: boolean;
}) {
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
          {breve ? t('esempioBreve') : t('esempio')}
        </IndicatoreStato>
      ) : null}
      {punto.attivo ? null : <IndicatoreStato stato="critico">{t('disattivato')}</IndicatoreStato>}
    </span>
  );
}
