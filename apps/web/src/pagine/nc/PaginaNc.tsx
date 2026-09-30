import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryElencoNc } from '../../api/nc.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { IndicatoreGravita } from './PaginaGravita.js';
import { dataOraNc, StatoNcIndicatore } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/nc');

/** F-051: non conformità della sede corrente (attive o tutte) e apertura di una nuova. */
export function PaginaNc() {
  const { t } = useTranslation('nc');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const [stato, setStato] = useState<'attive' | ''>('attive');
  const elenco = useQuery({
    ...queryElencoNc(tenantId, sede?.id ?? '', stato),
    enabled: sede !== undefined,
  });
  const puoAprire = ['scrittura', 'gestione'].includes(contesto.data?.permessi.nc.livello ?? '');

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">{t('titolo')}</h1>
          {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
        </div>
        {puoAprire ? (
          <Pulsante asChild>
            <Link to="/t/$tenantId/nc/nuova" params={{ tenantId }}>
              {t('nuova')}
            </Link>
          </Pulsante>
        ) : null}
      </header>
      <div role="group" aria-label={t('filtro')} className="flex gap-2">
        {(['attive', ''] as const).map((s) => (
          <Pulsante
            key={s || 'tutte'}
            variante={stato === s ? 'primario' : 'secondario'}
            aria-pressed={stato === s}
            onClick={() => {
              setStato(s);
            }}
          >
            {s === 'attive' ? t('attive') : t('tutte')}
          </Pulsante>
        ))}
      </div>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.nc.length === 0 ? (
        <p>{stato === 'attive' ? t('nessunaAttiva') : t('nessuna')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.nc.map((nc) => (
          <li key={nc.id}>
            <Link
              to="/t/$tenantId/nc/$ncId"
              params={{ tenantId, ncId: nc.id }}
              aria-label={t('apri', { codice: nc.codice, titolo: nc.titolo })}
              className="flex items-center justify-between gap-3 rounded-lg bg-white px-4 py-3 hover:bg-neutro-100"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-sm text-neutro-700">
                  {nc.codice} · {dataOraNc(nc.rilevataIl)}
                  {nc.origine === 'automatica' ? ` · ${t('automatica')}` : ''}
                </span>
                <span className="font-medium">{nc.titolo}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <StatoNcIndicatore stato={nc.stato} />
                  {nc.gravita ? <IndicatoreGravita gravita={nc.gravita} /> : null}
                  {nc.responsabile ? (
                    <span className="text-sm text-neutro-700">
                      {t('responsabileBreve', { nome: nc.responsabile.nome })}
                    </span>
                  ) : null}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
