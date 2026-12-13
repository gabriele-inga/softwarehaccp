import type { RichiestaExport } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { queryEsportazione, urlEsportazione, useRichiediExport } from '../api/export.js';
import { AvvisoErrore } from './AvvisoErrore.js';
import { ApriFile } from './anteprima/ApriFile.js';
import { sorgenteUrl } from './anteprima/sorgenti.js';

/**
 * F-165: chiede un PDF al worker e, appena pronto, mostra il pulsante per aprirlo nel
 * visualizzatore (F-237; resta comunque tra le esportazioni).
 */
export function ScaricaPdf({
  tenantId,
  richiesta,
  etichetta,
  etichettaAccessibile,
  nome,
}: {
  tenantId: string;
  richiesta: RichiestaExport;
  etichetta: string;
  etichettaAccessibile?: string;
  /** Titolo del visualizzatore (default: "PDF generato"). */
  nome?: string;
}) {
  const { t } = useTranslation('moduli');
  const { t: tAnteprima } = useTranslation('anteprima');
  const richiedi = useRichiediExport(tenantId);
  const id = richiedi.data?.id;
  const stato = useQuery({ ...queryEsportazione(tenantId, id ?? ''), enabled: id !== undefined });
  const e = stato.data;
  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        className="min-h-tocco self-start font-medium text-accento underline hover:text-accento-scuro disabled:text-neutro-600 disabled:no-underline"
        aria-label={etichettaAccessibile}
        disabled={
          richiedi.isPending ||
          (e !== undefined && e.stato !== 'completato' && e.stato !== 'errore')
        }
        onClick={() => {
          richiedi.mutate(richiesta);
        }}
      >
        {etichetta}
      </button>
      {richiedi.isPending || (id && (!e || e.stato === 'in_coda' || e.stato === 'in_corso')) ? (
        <span className="text-sm text-neutro-600" role="status">
          {t('inPreparazione')}
        </span>
      ) : null}
      {e?.stato === 'completato' && e.url ? (
        <ApriFile
          sorgente={sorgenteUrl(nome ?? tAnteprima('pdfGenerato'), () =>
            urlEsportazione(tenantId, e.id),
          )}
          className="flex min-h-tocco items-center self-start font-medium text-accento underline hover:text-accento-scuro"
        >
          {t('apriPdf')}
        </ApriFile>
      ) : null}
      {e?.stato === 'errore' ? (
        <span className="text-sm text-tono-critico">{t('errore')}</span>
      ) : null}
      {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
    </span>
  );
}
