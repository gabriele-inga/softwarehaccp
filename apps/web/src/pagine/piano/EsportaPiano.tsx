import { Pulsante } from '@haccp/ui';
import { Link } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';

/** F-078: PDF della versione del piano mostrata (bozza con filigrana, approvata con firma). */
export function EsportaPiano({
  tenantId,
  versioneId,
  numero,
}: {
  tenantId: string;
  versioneId: string;
  numero: number;
}) {
  const { t } = useTranslation('piano');
  const richiedi = useRichiediExport(tenantId);
  return (
    <>
      <Pulsante
        variante="secondario"
        className="w-full"
        disabled={richiedi.isPending}
        aria-busy={richiedi.isPending}
        onClick={() => {
          richiedi.mutate({ tipo: 'piano', versioneId });
        }}
      >
        <Download aria-hidden="true" className="size-4" />
        {richiedi.isPending ? t('esporta.richiesta') : t('esporta.prepara', { n: numero })}
      </Pulsante>
      {richiedi.isSuccess ? (
        <AvvisoOk>
          {t('esporta.richiesto')}{' '}
          <Link
            to="/t/$tenantId/esportazioni"
            params={{ tenantId }}
            className="font-medium text-accento underline"
          >
            {t('esporta.vai')}
          </Link>
        </AvvisoOk>
      ) : null}
      {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
    </>
  );
}
