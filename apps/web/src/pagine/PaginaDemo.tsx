import { formattaData } from '@haccp/shared';
import { IndicatoreStato, Pulsante } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

/** Pagina iniziale provvisoria: mostra token, stati e componenti della shell. */
export function PaginaDemo() {
  const { t } = useTranslation('demo');

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        <p className="text-neutro-700">{t('introduzione')}</p>
        <p className="text-neutro-600">{t('oggi', { data: formattaData(new Date()) })}</p>
      </header>

      <section aria-labelledby="titolo-stati" className="flex flex-col gap-3">
        <h2 id="titolo-stati" className="text-lg font-semibold">
          {t('titoloStati')}
        </h2>
        <ul className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <li>
            <IndicatoreStato stato="ok">{t('statoOk')}</IndicatoreStato>
          </li>
          <li>
            <IndicatoreStato stato="attenzione">{t('statoAttenzione')}</IndicatoreStato>
          </li>
          <li>
            <IndicatoreStato stato="critico">{t('statoCritico')}</IndicatoreStato>
          </li>
        </ul>
      </section>

      <section aria-labelledby="titolo-azioni" className="flex flex-col gap-3">
        <h2 id="titolo-azioni" className="text-lg font-semibold">
          {t('titoloAzioni')}
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Pulsante>{t('azionePrimaria')}</Pulsante>
          <Pulsante variante="secondario">{t('azioneSecondaria')}</Pulsante>
        </div>
      </section>

      <p className="text-sm text-neutro-600">{t('nota')}</p>
    </div>
  );
}
