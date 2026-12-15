import type { StatoScadenza } from '@haccp/shared';
import { formattaData } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteFile } from '../../componenti/anteprima/sorgenti.js';

/** Data `YYYY-MM-DD` in formato italiano senza passare dal fuso orario. */
export const dataIt = (d: string) => d.split('-').reverse().join('/');

/** Stato della scadenza con colore, simbolo e testo; `compatto` nelle colonne degli elenchi. */
export function StatoScadenzaDoc({
  stato,
  scadenza,
  compatto = false,
}: {
  stato: StatoScadenza;
  scadenza: string | null;
  compatto?: boolean;
}) {
  const { t } = useTranslation('documenti');
  if (stato === 'nessuna' || !scadenza) return null;
  const testo = t(`scadenze.${stato}`, { data: dataIt(scadenza) });
  const tono = stato === 'scaduto' ? 'critico' : stato === 'in_scadenza' ? 'attenzione' : 'ok';
  return (
    <IndicatoreStato stato={tono} {...(compatto ? { className: 'px-2 text-xs' } : {})}>
      {testo}
    </IndicatoreStato>
  );
}

/**
 * Apertura di un file nel visualizzatore (F-237): l'URL firmato si chiede solo all'apertura
 * (`anteprima` nell'audit) o al clic su "Scarica" (`scarica`).
 */
export function Scarica({
  tenantId,
  fileId,
  nome,
}: {
  tenantId: string;
  fileId: string;
  nome: string;
}) {
  const { t } = useTranslation('anteprima');
  return (
    <ApriFile
      sorgente={sorgenteFile(tenantId, fileId, nome)}
      aria-label={t('apri', { nome })}
      className="inline-flex min-h-tocco items-center gap-2 text-left font-medium text-accento underline"
    >
      <FileText aria-hidden="true" className="size-5 shrink-0" />
      {nome}
    </ApriFile>
  );
}

export { formattaData };
