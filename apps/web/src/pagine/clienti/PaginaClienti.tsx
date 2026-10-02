import { schemaClienti, type Cliente } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';

const queryClienti = {
  queryKey: ['consulente', 'clienti'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.get('/consulente/clienti', schemaClienti, signal),
};

function Semaforo({ c }: { c: Cliente }) {
  const { t } = useTranslation('clienti');
  if (c.stato === 'da_configurare')
    return <IndicatoreStato stato="attenzione">{t('daConfigurare')}</IndicatoreStato>;
  if (c.stato === 'attenzione')
    return (
      <span className="flex flex-wrap gap-2">
        {c.ncAperte > 0 ? (
          <IndicatoreStato stato="critico">{t('ncAperte', { count: c.ncAperte })}</IndicatoreStato>
        ) : null}
        {c.mancati > 0 ? (
          <IndicatoreStato stato="attenzione">{t('mancati', { count: c.mancati })}</IndicatoreStato>
        ) : null}
        {c.scadenze > 0 ? (
          <IndicatoreStato stato="attenzione">
            {t('scadenze', { count: c.scadenze })}
          </IndicatoreStato>
        ) : null}
      </span>
    );
  return <IndicatoreStato stato="ok">{t('inOrdine')}</IndicatoreStato>;
}

/**
 * F-023 (docs/07 W-04): le aziende in cui si è Consulente, con il semaforo di sintesi; un tocco
 * apre l'azienda (stesso login, contesto dell'azienda scelta).
 */
export function PaginaClienti() {
  const { t } = useTranslation('clienti');
  const clienti = useQuery(queryClienti);
  const [q, setQ] = useState('');
  const elenco = (clienti.data?.clienti ?? []).filter((c) =>
    c.ragioneSociale.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">
        {t('titolo', { count: clienti.data?.clienti.length ?? 0 })}
      </h1>
      <Campo
        etichetta={t('cerca')}
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
        }}
      />
      {clienti.error ? <AvvisoErrore errore={clienti.error} /> : null}
      {clienti.isSuccess && clienti.data.clienti.length === 0 ? <p>{t('nessuno')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.map((c) => (
          <li key={c.tenantId}>
            <Link
              to="/t/$tenantId"
              params={{ tenantId: c.tenantId }}
              aria-label={t('apri', { nome: c.ragioneSociale })}
              aria-describedby={`sintesi-${c.tenantId}`}
              className="flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-white px-4 py-3 hover:bg-neutro-100"
            >
              <span id={`sintesi-${c.tenantId}`} className="flex min-w-0 flex-col gap-1">
                <span className="font-medium">{c.ragioneSociale}</span>
                <span className="text-sm text-neutro-700">
                  {t('sedi', { count: c.sedi })}
                  {c.puntiDaConfigurare > 0
                    ? ` · ${t('puntiDaConfigurare', { count: c.puntiDaConfigurare })}`
                    : ''}
                </span>
                <Semaforo c={c} />
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-neutro-700">{t('nota')}</p>
    </div>
  );
}
