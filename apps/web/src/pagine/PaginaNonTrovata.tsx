import { Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

export function PaginaNonTrovata() {
  const { t } = useTranslation(['nonTrovata', 'inPreparazione']);

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start gap-4">
      <h1 className="text-2xl font-bold">{t('nonTrovata:titolo')}</h1>
      <p className="text-neutro-700">{t('nonTrovata:testo')}</p>
      <Pulsante asChild variante="secondario">
        <Link to="/">{t('inPreparazione:tornaInizio')}</Link>
      </Pulsante>
    </div>
  );
}
