import { dataLocale } from '@haccp/shared';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

/** F-077: PDF dei registri della sede per un periodo (preparato dal worker). */
export function EsportaRegistri({
  tenantId,
  sedeId,
  dal,
  al,
}: {
  tenantId: string;
  sedeId: string;
  dal?: string | undefined;
  al?: string | undefined;
}) {
  const { t } = useTranslation('registri');
  const oggi = dataLocale(new Date());
  const [periodo, setPeriodo] = useState({ dal: dal ?? `${oggi.slice(0, 8)}01`, al: al ?? oggi });
  const richiedi = useRichiediExport(tenantId);
  function invia(e: FormEvent) {
    e.preventDefault();
    richiedi.mutate({ tipo: 'registri', sedeId, dal: periodo.dal, al: periodo.al });
  }
  return (
    <details className="rounded-lg bg-superficie px-4 py-1 shadow-scheda">
      <summary className="min-h-tocco cursor-pointer content-center font-medium">
        {t('esporta.titolo')}
      </summary>
      <form noValidate onSubmit={invia} className="mb-3 mt-2 flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo
            etichetta={t('esporta.dal')}
            type="date"
            value={periodo.dal}
            onChange={(e) => {
              setPeriodo((p) => ({ ...p, dal: e.target.value }));
            }}
          />
          <Campo
            etichetta={t('esporta.al')}
            type="date"
            value={periodo.al}
            onChange={(e) => {
              setPeriodo((p) => ({ ...p, al: e.target.value }));
            }}
          />
        </div>
        {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
        {richiedi.isSuccess ? (
          <AvvisoOk>
            {t('esporta.richiesto')}{' '}
            <Link to="/t/$tenantId/esportazioni" params={{ tenantId }} className="underline">
              {t('esporta.vai')}
            </Link>
          </AvvisoOk>
        ) : null}
        <InviaModulo
          inCorso={richiedi.isPending}
          testo={t('esporta.prepara')}
          testoInCorso={t('esporta.richiesta')}
        />
      </form>
    </details>
  );
}
