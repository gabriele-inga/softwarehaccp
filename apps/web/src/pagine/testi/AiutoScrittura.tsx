import { useTranslation } from 'react-i18next';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';

/** F-270: come si scrive un documento a blocchi, nel pulsante «?» delle due pagine di scrittura. */
export function AiutoScrittura() {
  const { t } = useTranslation('testi');
  return (
    <Aiuto argomento={t('argomentoAiuto')}>
      <p>{t('spiegazione')}</p>
      <p>{t('spiegazioneGrassettoAMano')}</p>
      <p>{t('spiegazioneSalva')}</p>
    </Aiuto>
  );
}
