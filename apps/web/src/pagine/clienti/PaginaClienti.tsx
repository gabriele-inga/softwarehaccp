import { schemaClienti, type Cliente } from '@haccp/shared';
import {
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IndicatoreStato,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo', { count: clienti.data?.clienti.length ?? 0 })} />
      <Campo
        etichetta={t('cerca')}
        type="search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
        }}
      />
      {clienti.error ? <AvvisoErrore errore={clienti.error} /> : null}
      {clienti.isSuccess && clienti.data.clienti.length === 0 ? (
        <p className="text-neutro-600">{t('nessuno')}</p>
      ) : null}
      {elenco.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.map((c) => (
              <li key={c.tenantId}>
                <Link
                  to="/t/$tenantId"
                  params={{ tenantId: c.tenantId }}
                  aria-label={t('apri', { nome: c.ragioneSociale })}
                  aria-describedby={`sintesi-${c.tenantId}`}
                  className={classiRigaElenco}
                >
                  <span id={`sintesi-${c.tenantId}`} className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium">{c.ragioneSociale}</span>
                    <span className="text-sm text-neutro-600">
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
          </ElencoRighe>
        </Scheda>
      ) : null}
      <p className="text-sm text-neutro-600">{t('nota')}</p>
    </ContenitorePagina>
  );
}
