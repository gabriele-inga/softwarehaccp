import type { Esito } from '@haccp/shared';
import { Badge, IndicatoreStato } from '@haccp/ui';
import { useTranslation } from 'react-i18next';

export const dataOra = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** Esito di una registrazione: sempre simbolo e parola, mai il solo colore. */
export function StatoEsito({ esito }: { esito: Esito }) {
  const { t } = useTranslation('registri');
  if (esito === 'non_conforme')
    return <IndicatoreStato stato="critico">{t('fuoriLimite')}</IndicatoreStato>;
  if (esito === 'conforme') return <IndicatoreStato stato="ok">{t('nelLimiti')}</IndicatoreStato>;
  if (esito === 'senza_limite')
    return <IndicatoreStato stato="neutro">{t('senzaLimite')}</IndicatoreStato>;
  return <IndicatoreStato stato="attenzione">{t('nonApplicabile')}</IndicatoreStato>;
}

/** Segni secondari di una registrazione: corretta, inserita in ritardo, fatta offline. */
export function Segni({
  corretta,
  tardiva,
  offline,
}: {
  corretta: boolean;
  tardiva: boolean;
  offline: boolean;
}) {
  const { t } = useTranslation('registri');
  const segni = [
    corretta ? t('corretta') : null,
    tardiva ? t('tardiva') : null,
    offline ? t('offline') : null,
  ].filter((s) => s !== null);
  return segni.length > 0 ? (
    <span className="flex flex-wrap gap-1">
      {segni.map((s) => (
        <Badge key={s} tono="info">
          {s}
        </Badge>
      ))}
    </span>
  ) : null;
}
