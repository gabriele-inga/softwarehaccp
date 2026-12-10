import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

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
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        richiedi.mutate({ tipo: 'piano', versioneId });
      }}
      className="flex flex-col gap-2"
    >
      {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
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
      <InviaModulo
        inCorso={richiedi.isPending}
        testo={t('esporta.prepara', { n: numero })}
        testoInCorso={t('esporta.richiesta')}
      />
    </form>
  );
}
