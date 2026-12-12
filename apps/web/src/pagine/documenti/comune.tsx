import type { StatoScadenza } from '@haccp/shared';
import { formattaData } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryUrlFile } from '../../api/file.js';

/** Data `YYYY-MM-DD` in formato italiano senza passare dal fuso orario. */
export const dataIt = (d: string) => d.split('-').reverse().join('/');

/** Stato della scadenza con colore, simbolo e testo. */
export function StatoScadenzaDoc({
  stato,
  scadenza,
}: {
  stato: StatoScadenza;
  scadenza: string | null;
}) {
  const { t } = useTranslation('documenti');
  if (stato === 'nessuna' || !scadenza) return null;
  const testo = t(`scadenze.${stato}`, { data: dataIt(scadenza) });
  if (stato === 'scaduto') return <IndicatoreStato stato="critico">{testo}</IndicatoreStato>;
  if (stato === 'in_scadenza') return <IndicatoreStato stato="attenzione">{testo}</IndicatoreStato>;
  return <IndicatoreStato stato="ok">{testo}</IndicatoreStato>;
}

/** Collegamento di download (URL firmato; lo scaricamento finisce nell'audit). */
export function Scarica({
  tenantId,
  fileId,
  nome,
}: {
  tenantId: string;
  fileId: string;
  nome: string;
}) {
  const { t } = useTranslation('documenti');
  const url = useQuery(queryUrlFile(tenantId, fileId));
  return (
    <a
      href={url.data?.url}
      target="_blank"
      rel="noreferrer"
      aria-label={t('scarica', { nome })}
      className="inline-flex min-h-tocco items-center gap-2 font-medium text-accento underline"
    >
      <Download aria-hidden="true" className="size-5" />
      {nome}
    </a>
  );
}

export { formattaData };
