import { Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { VoceNavigazione } from '../navigazione.js';

/** Segnaposto delle sezioni non ancora realizzate. */
export function PaginaInPreparazione({ sezione }: { sezione: VoceNavigazione['etichetta'] }) {
  const { t } = useTranslation(['nav', 'inPreparazione']);

  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start gap-4">
      <h1 className="text-2xl font-bold">{t(`nav:${sezione}`)}</h1>
      <p className="text-neutro-700">{t('inPreparazione:testo')}</p>
      <Pulsante asChild variante="secondario">
        <Link to="/">{t('inPreparazione:tornaInizio')}</Link>
      </Pulsante>
    </div>
  );
}
