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

/** Un giorno `AAAA-MM-GG` scritto all'italiana (`GG/MM/AAAA`), senza passare dal fuso orario. */
export const giornoNc = (giorno: string) => giorno.split('-').reverse().join('/');

/** Scheda scritta a mano (moduli e sezioni con il loro elemento): stesso vetro di `Scheda`. */
export const classeSchedaNc =
  'flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda md:p-5';

/** Stato della NC con colore, simbolo e testo (docs/07: rosso = NC aperta). */
export function StatoNcIndicatore({ stato }: { stato: StatoNc }) {
  const { t } = useTranslation('nc');
  const testo = t(`stati.${stato}`);
  if (stato === 'aperta') return <IndicatoreStato stato="critico">{testo}</IndicatoreStato>;
  if (stato === 'chiusa') return <IndicatoreStato stato="ok">{testo}</IndicatoreStato>;
  if (stato === 'annullata')
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg bg-tono-neutro-sfondo px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap text-tono-neutro">
        <span aria-hidden="true">–</span>
        <span>{testo}</span>
      </span>
    );
  return <IndicatoreStato stato="attenzione">{testo}</IndicatoreStato>;
}
