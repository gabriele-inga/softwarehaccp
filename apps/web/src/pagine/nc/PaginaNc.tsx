import {
  classiControllo,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryElencoNc, queryGravita } from '../../api/nc.js';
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
  const [gravita, setGravita] = useState('');
  const [dal, setDal] = useState('');
  const [al, setAl] = useState('');
  const elencoGravita = useQuery(queryGravita(tenantId));
  const elenco = useQuery({
    ...queryElencoNc(tenantId, sede?.id ?? '', { stato, gravita, dal, al }),
    enabled: sede !== undefined,
  });
  const puoAprire = ['scrittura', 'gestione'].includes(contesto.data?.permessi.nc.livello ?? '');

  return (
    <ContenitorePagina>
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={
          puoAprire ? (
            <Pulsante asChild>
              <Link to="/t/$tenantId/nc/nuova" params={{ tenantId }}>
                {t('nuova')}
              </Link>
            </Pulsante>
          ) : null
        }
      />
      <Scheda>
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
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {elencoGravita.data && elencoGravita.data.gravita.length > 0 ? (
            <label className="col-span-2 flex flex-col gap-1 md:col-span-1">
              <span className="text-sm font-medium">{t('campi.gravita')}</span>
              <select
                className={classiControllo()}
                value={gravita}
                onChange={(e) => {
                  setGravita(e.target.value);
                }}
              >
                <option value="">{t('tutteGravita')}</option>
                {elencoGravita.data.gravita.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t('dal')}</span>
            <input
              type="date"
              className={classiControllo()}
              value={dal}
              onChange={(e) => {
                setDal(e.target.value);
              }}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">{t('al')}</span>
            <input
              type="date"
              className={classiControllo()}
              value={al}
              onChange={(e) => {
                setAl(e.target.value);
              }}
            />
          </label>
        </div>
      </Scheda>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.nc.length === 0 ? (
        <Scheda>
          <p className="text-neutro-600">
            {stato === 'attive' ? t('nessunaAttiva') : t('nessuna')}
          </p>
        </Scheda>
      ) : null}
      {elenco.data && elenco.data.nc.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.data?.nc.map((nc) => (
              <li key={nc.id}>
                <Link
                  to="/t/$tenantId/nc/$ncId"
                  params={{ tenantId, ncId: nc.id }}
                  aria-label={t('apri', { codice: nc.codice, titolo: nc.titolo })}
                  className={classiRigaElenco}
                >
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="text-sm text-neutro-600">
                      {nc.codice} · {dataOraNc(nc.rilevataIl)}
                      {nc.origine === 'automatica' ? ` · ${t('automatica')}` : ''}
                    </span>
                    <span className="font-medium">{nc.titolo}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatoNcIndicatore stato={nc.stato} />
                      {nc.gravita ? <IndicatoreGravita gravita={nc.gravita} /> : null}
                      {nc.responsabile ? (
                        <span className="text-sm text-neutro-600">
                          {t('responsabileBreve', { nome: nc.responsabile.nome })}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
