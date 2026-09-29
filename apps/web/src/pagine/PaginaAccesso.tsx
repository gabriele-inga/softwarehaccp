import { useTranslation } from 'react-i18next';

/** Segnaposto della pagina di accesso: il modulo di login arriva con F-010. */
export function PaginaAccesso() {
  const { t } = useTranslation('accesso');

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('testo')}</p>
    </div>
  );
}
