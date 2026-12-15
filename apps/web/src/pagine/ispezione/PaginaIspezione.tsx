import { CampoTesto, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Maximize, Package } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { queryPlanimetrie } from '../../api/planimetrie.js';
import { queryIspezione, useAvvioIspezione, type PeriodoIspezione } from '../../api/ispezione.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { Scarica } from '../documenti/comune.js';
import { SezionePlanimetrie } from '../planimetrie/VistaPlanimetria.js';
import { PannelloAccessoIspettore } from './PannelloAccessoIspettore.js';
import { data, giornoDi, Sezione, SezioniIspezione } from './sezioni.js';

const rotta = getRouteApi('/t/$tenantId/ispezione');

function VistaIspezione({
  tenantId,
  sedeId,
  nomeSede,
}: {
  tenantId: string;
  sedeId: string;
  nomeSede: string;
}) {
  const { t } = useTranslation('ispezione');
  const contesto = useQuery(queryContesto(tenantId));

  const [periodo, setPeriodo] = useState<PeriodoIspezione>({});
  const vista = useQuery(queryIspezione(tenantId, sedeId, periodo));
  // F-226: planimetrie dei locali (stesso permesso della vista: registri in lettura).
  const planimetrie = useQuery(queryPlanimetrie(tenantId, sedeId));
  const avvio = useAvvioIspezione(tenantId, sedeId);
  const pacchetto = useRichiediExport(tenantId);
  const avviata = useRef(false);
  useEffect(() => {
    if (avviata.current) return;
    avviata.current = true;
    avvio.mutate({});
  }, [avvio]);
  const v = vista.data;
  const dal = periodo.dal ?? v?.dal ?? '';
  const al = periodo.al ?? v?.al ?? '';
  const esporta = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.export.livello ?? 'nessuno',
  );
  const gestisceLink = ['admin', 'responsabile_haccp'].includes(contesto.data?.ruolo ?? '');
  const schermoIntero =
    typeof document !== 'undefined' && document.fullscreenEnabled
      ? () => void document.documentElement.requestFullscreen()
      : null;
  return (
    <>
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <>
            {nomeSede}
            {v ? <span aria-hidden="true"> · </span> : null}
            <span role="status" className="tabular-nums">
              {v ? t('periodoMostrato', { dal: data(v.dal), al: data(v.al) }) : null}
            </span>
          </>
        }
        azioni={
          esporta && v ? (
            <Pulsante
              type="button"
              disabled={pacchetto.isPending}
              onClick={() => {
                pacchetto.mutate({ tipo: 'pacchetto_ispezione', sedeId, dal, al });
              }}
            >
              <Package aria-hidden="true" className="size-4" />
              {t('pacchetto')}
            </Pulsante>
          ) : null
        }
      />
      <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
      <BarraStrumenti
        filtri={
          <>
            <FiltroBarra etichetta={t('dal')}>
              <CampoTesto
                type="date"
                className="md:w-36"
                value={dal}
                max={al || undefined}
                onChange={(e) => {
                  const x = e.target.value;
                  if (x) setPeriodo({ dal: x, al });
                }}
              />
            </FiltroBarra>
            <FiltroBarra etichetta={t('al')}>
              <CampoTesto
                type="date"
                className="md:w-36"
                value={al}
                min={dal || undefined}
                onChange={(e) => {
                  const x = e.target.value;
                  if (x) setPeriodo({ dal, al: x });
                }}
              />
            </FiltroBarra>
          </>
        }
        filtriAttivi={periodo.dal ? 1 : 0}
        onTogliFiltri={() => {
          setPeriodo({});
        }}
        azioni={[
          schermoIntero
            ? [
                {
                  id: 'schermo-intero',
                  Icona: Maximize,
                  etichetta: t('schermoIntero'),
                  onScegli: schermoIntero,
                },
              ]
            : [],
        ]}
      />
      {gestisceLink && v ? (
        // F-172: link con QR in sola lettura per l'organo di controllo (Admin e Resp. HACCP).
        <PannelloAccessoIspettore tenantId={tenantId} sedeId={sedeId} dal={dal} al={al} />
      ) : null}
      {pacchetto.isSuccess ? (
        <AvvisoOk>
          {t('pacchettoRichiesto')}{' '}
          <Link
            to="/t/$tenantId/esportazioni"
            params={{ tenantId }}
            className="font-medium underline"
          >
            {t('vaiEsportazioni')}
          </Link>
        </AvvisoOk>
      ) : null}
      {pacchetto.error ? <AvvisoErrore errore={pacchetto.error} /> : null}
      {avvio.error ? <AvvisoErrore errore={avvio.error} /> : null}
      {vista.error ? <AvvisoErrore errore={vista.error} /> : null}
      {vista.isPending ? <AttesaElenco /> : null}
      {v ? (
        // F-270: da 1280 px le sezioni scorrono su due colonne, nello stesso ordine e senza buchi
        // quando una è molto più lunga dell'altra.
        <div className="flex flex-col gap-4 xl:block xl:columns-2 xl:gap-4 xl:*:mb-4 xl:*:break-inside-avoid">
          <SezioniIspezione
            v={v}
            conManuale={v.manuale !== undefined && v.documenti !== null}
            scarica={(fileId, nome) => <Scarica tenantId={tenantId} fileId={fileId} nome={nome} />}
            planimetrie={
              planimetrie.data && planimetrie.data.planimetrie.length > 0 ? (
                <SezionePlanimetrie
                  planimetrie={planimetrie.data.planimetrie}
                  urlDi={(p) =>
                    planimetrie.data.planimetrie.find((x) => x.id === p.id)?.url ?? null
                  }
                />
              ) : null
            }
            storicoPulizie={
              <Link
                to="/t/$tenantId/pulizie/storico"
                params={{ tenantId }}
                className="flex min-h-tocco items-center font-medium text-accento underline"
              >
                {t('storicoPulizie')}
              </Link>
            }
          />
          {v.verifiche ? (
            <Sezione
              id="ispezione-verifiche"
              titolo={t('verifiche')}
              vuoto={t('nessunaVerifica')}
              voci={v.verifiche.map((x) => ({
                chiave: x.id,
                testo: (
                  <Link
                    to="/t/$tenantId/verifiche/$verificaId"
                    params={{ tenantId, verificaId: x.id }}
                    className="text-accento underline"
                  >
                    {t('voceVerifica', { titolo: x.titolo, data: data(x.pianificataIl) })}
                  </Link>
                ),
                dettaglio:
                  x.stato === 'completata' && x.eseguitaIl
                    ? t('verificaCompletata', {
                        count: x.nonConformi,
                        data: giornoDi(x.eseguitaIl),
                      })
                    : t('verificaPianificata'),
              }))}
            />
          ) : null}
          {v.lottiInGiacenza !== null && v.lottiInGiacenza > 0 ? (
            <p className="flex flex-wrap items-center gap-3">
              <span>{t('lotti', { count: v.lottiInGiacenza })}</span>
              <Link
                to="/t/$tenantId/lotti"
                params={{ tenantId }}
                className="flex min-h-tocco items-center font-medium text-accento underline"
              >
                {t('vediLotti')}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * F-148: modalità ispezione della sede corrente, in sola lettura. F-270: periodo e schermo intero
 * nella barra strumenti, sezioni affiancate; i contenuti sono quelli di sempre.
 */
export function PaginaIspezione() {
  const { t } = useTranslation('ispezione');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  return (
    <ContenitorePagina larghezza="piena">
      {sede ? (
        <VistaIspezione key={sede.id} tenantId={tenantId} sedeId={sede.id} nomeSede={sede.nome} />
      ) : (
        <IntestazionePagina titolo={t('titolo')} />
      )}
    </ContenitorePagina>
  );
}
