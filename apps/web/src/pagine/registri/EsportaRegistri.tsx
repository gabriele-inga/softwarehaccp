import { dataLocale } from '@haccp/shared';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

/**
 * F-077: PDF dei registri della sede per un periodo (preparato dal worker). F-266: è il pannello
 * che si apre dall'azione «Esporta in PDF» dell'intestazione, con il periodo su una riga.
 */
export function EsportaRegistri({
  id,
  tenantId,
  sedeId,
  dal,
  al,
}: {
  /** Id del pannello, per `aria-controls` del pulsante che lo apre. */
  id: string;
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
    <section
      id={id}
      aria-label={t('esporta.titolo')}
      className="flex animate-comparsa flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda motion-reduce:animate-dissolvenza"
    >
      <p className="text-sm text-neutro-600">{t('esporta.descrizione')}</p>
      <form
        noValidate
        onSubmit={invia}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[12rem_12rem_auto] lg:items-end lg:justify-start"
      >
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
        <div className="sm:col-span-2 lg:col-span-1">
          <InviaModulo
            inCorso={richiedi.isPending}
            testo={t('esporta.prepara')}
            testoInCorso={t('esporta.richiesta')}
          />
        </div>
      </form>
      {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
      {richiedi.isSuccess ? (
        <AvvisoOk>
          {t('esporta.richiesto')}{' '}
          <Link to="/t/$tenantId/esportazioni" params={{ tenantId }} className="underline">
            {t('esporta.vai')}
          </Link>
        </AvvisoOk>
      ) : null}
    </section>
  );
}
