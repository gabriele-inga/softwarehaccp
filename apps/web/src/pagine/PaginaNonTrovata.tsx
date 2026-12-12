import { ContenitorePagina, IntestazionePagina, Pulsante, Scheda } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

export function PaginaNonTrovata() {
  const { t } = useTranslation(['nonTrovata', 'inPreparazione']);

  return (
    <ContenitorePagina larghezza="stretta">
      <Scheda className="items-start gap-4 md:p-6">
        <IntestazionePagina titolo={t('nonTrovata:titolo')} />
        <p className="text-neutro-600">{t('nonTrovata:testo')}</p>
        <Pulsante asChild variante="secondario">
          <Link to="/">{t('inPreparazione:tornaInizio')}</Link>
        </Pulsante>
      </Scheda>
    </ContenitorePagina>
  );
}
