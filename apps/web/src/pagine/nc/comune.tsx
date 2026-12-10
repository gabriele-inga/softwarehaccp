import type { StatoNc } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

export const dataOraNc = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** Stato della NC con colore, simbolo e testo (docs/07: rosso = NC aperta). */
export function StatoNcIndicatore({ stato }: { stato: StatoNc }) {
  const { t } = useTranslation('nc');
  const testo = t(`stati.${stato}`);
  if (stato === 'aperta') return <IndicatoreStato stato="critico">{testo}</IndicatoreStato>;
  if (stato === 'chiusa') return <IndicatoreStato stato="ok">{testo}</IndicatoreStato>;
  if (stato === 'annullata')
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-tono-neutro-sfondo px-2 py-1 text-sm font-semibold text-tono-neutro">
        <span aria-hidden="true">–</span>
        <span>{testo}</span>
      </span>
    );
  return <IndicatoreStato stato="attenzione">{testo}</IndicatoreStato>;
}
