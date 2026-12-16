import { classi, ContenitorePagina, ElencoRighe, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ClipboardPen, Factory, FileDown, Layers, Lock, Package, Printer } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import {
  queryAlberoTracciabilita,
  queryCercaLottiTracciabili,
  urlCsvAlbero,
  type OrigineAlbero,
} from '../../api/richiamo.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { stampaSola } from '../../componenti/stampa.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { classeVoceCollegata, ContenutoVoce, ModuloRicerca } from './comune-elenco.js';
import { ApriNelRegistro, BloccoLotti, LottoBloccato } from './OperazioniRichiamo.js';
import { data, giornoDi, Report, StatoLotto } from './ReportTracciabilita.js';

const rotta = getRouteApi('/t/$tenantId/tracciabilita/clienti');

/** Lotti ricevuti e di produzione trovati, affiancati su desktop. */
function Risultati({
  tenantId,
  sedeId,
  cercato,
}: {
  tenantId: string;
  sedeId: string;
  cercato: string;
}) {
  const { t } = useTranslation('richiamo');
  const r = useQuery(queryCercaLottiTracciabili(tenantId, sedeId, cercato));
  if (r.error) return <AvvisoErrore errore={r.error} />;
  if (!r.data) return <AttesaElenco />;
  const { lottiMateria, lottiProduzione } = r.data;
  if (lottiMateria.length === 0 && lottiProduzione.length === 0)
    return <ElencoVuoto titolo={t('nessunRisultato')} testo={t('senzaRisultati')} />;
  return (
    <div
      className={classi(
        'grid gap-4 lg:items-start',
        lottiMateria.length > 0 && lottiProduzione.length > 0 && 'lg:grid-cols-2',
      )}
    >
      {lottiMateria.length > 0 ? (
        <SchedaElenco
          titolo={t('lottiMateria')}
          Icona={Package}
          conteggio={lottiMateria.length}
          inAttesa={false}
        >
          <ElencoRighe className="divide-primario/10">
            {lottiMateria.map((l) => (
              <li key={l.id}>
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  search={{ lotto: l.id }}
                  className={classeVoceCollegata}
                >
                  <ContenutoVoce
                    nome={t('voceMateria', { materia: l.materia, codice: l.codice })}
                    dettaglio={t('dettaglioMateria', {
                      fornitore: l.fornitore ?? '—',
                      ricevuto: giornoDi(l.ricevutoIl),
                      scadenza: data(l.scadenza),
                    })}
                    stato={<StatoLotto stato={l.stato} />}
                  />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </SchedaElenco>
      ) : null}
      {lottiProduzione.length > 0 ? (
        <SchedaElenco
          titolo={t('lottiProduzione')}
          Icona={Factory}
          conteggio={lottiProduzione.length}
          inAttesa={false}
        >
          <ElencoRighe className="divide-primario/10">
            {lottiProduzione.map((l) => (
              <li key={l.id}>
                <Link
                  to="/t/$tenantId/tracciabilita/clienti"
                  params={{ tenantId }}
                  search={{ produzione: l.id }}
                  className={classeVoceCollegata}
                >
                  <ContenutoVoce
                    nome={t('voceProduzione', { prodotto: l.prodotto, codice: l.codice })}
                    dettaglio={t('dettaglioProduzione', {
                      data: data(l.prodottoIl),
                      scadenza: data(l.scadenza),
                    })}
                    stato={<StatoLotto stato={l.stato} />}
                  />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </SchedaElenco>
      ) : null}
    </div>
  );
}

/**
 * F-206: albero di tracciabilità di un lotto fino ai clienti, simulazione di richiamo e blocco.
 * F-270: la ricerca resta in testa e nell'URL; simulazione, CSV e stampa in una barra; «Apri nel
 * registro» (F-244) e «Blocca i lotti coinvolti» sono pulsanti che aprono il pannello laterale.
 */
export function PaginaRichiamo() {
  const { t } = useTranslation('richiamo');
  const { t: tRichiami } = useTranslation('richiami');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const search = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const origine: OrigineAlbero | null = search.lotto
    ? { lottoId: search.lotto }
    : search.produzione
      ? { lottoProduzioneId: search.produzione }
      : null;
  const albero = useQuery({
    ...queryAlberoTracciabilita(tenantId, sede?.id ?? '', origine ?? { lottoId: '' }),
    enabled: sede !== undefined && origine !== null,
  });
  const [simulazione, setSimulazione] = useState(false);
  const [pannello, setPannello] = useState<'registro' | 'blocco' | null>(null);
  const [bloccati, setBloccati] = useState<number | null>(null);
  const approva = contesto.data?.permessi.richiami.approvazione ?? false;
  const a = origine ? albero.data : undefined;
  const bloccabili = a?.riepilogo.lotti.filter((l) => l.bloccabile) ?? [];
  // In una simulazione non si blocca e non si apre nulla: i pulsanti non ci sono.
  const opera = approva && !simulazione;
  const apri = (quale: 'registro' | 'blocco') => {
    setBloccati(null);
    setPannello(quale);
  };
  const chiudi = () => {
    setPannello(null);
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={
          a && opera ? (
            <>
              {bloccabili.length > 0 ? (
                <Pulsante
                  variante="secondario"
                  onClick={() => {
                    apri('blocco');
                  }}
                >
                  <Lock aria-hidden="true" className="size-4" />
                  {t('blocco')}
                </Pulsante>
              ) : null}
              <Pulsante
                onClick={() => {
                  apri('registro');
                }}
              >
                <ClipboardPen aria-hidden="true" className="size-4" />
                {tRichiami('apri')}
              </Pulsante>
            </>
          ) : null
        }
      />
      {sede ? (
        <>
          <ModuloRicerca
            etichetta={t('cerca')}
            azione={t('bottoneCerca')}
            iniziale={search.cerca ?? ''}
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
            onCerca={(testo) => {
              const cerca = testo.slice(0, 100);
              setSimulazione(false);
              setBloccati(null);
              void navigate({ search: cerca ? { cerca } : {} });
            }}
          />
          {origine ? null : search.cerca ? (
            <Risultati tenantId={tenantId} sedeId={sede.id} cercato={search.cerca} />
          ) : (
            <ElencoVuoto
              illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
              titolo={t('daCercare')}
              testo={t('cheCosaSiVede')}
            />
          )}
        </>
      ) : null}
      {origine && albero.error ? <AvvisoErrore errore={albero.error} /> : null}
      {origine && albero.isPending ? <AttesaElenco /> : null}
      {a && sede && origine ? (
        <>
          <BarraStrumenti
            inizio={
              <div className="pl-2.5">
                <FiltroCasella
                  etichetta={t('simulazione')}
                  attivo={simulazione}
                  onCambia={setSimulazione}
                />
              </div>
            }
            azioni={[
              [
                {
                  id: 'csv',
                  Icona: FileDown,
                  etichetta: t('scaricaCsv'),
                  spiegazione: t('spiegazioneCsv'),
                  file: sorgenteUrl(
                    simulazione ? t('nomeCsvSimulazione') : t('nomeCsv'),
                    urlCsvAlbero(tenantId, sede.id, origine, simulazione),
                  ),
                },
                {
                  id: 'stampa',
                  Icona: Printer,
                  etichetta: t('stampa'),
                  spiegazione: t('spiegazioneStampa'),
                  onScegli: stampaSola,
                },
              ],
              'lottoId' in origine
                ? [
                    {
                      id: 'catena',
                      Icona: Layers,
                      etichetta: t('vaiCatenaPreparazioni'),
                      spiegazione: t('spiegazioneCatena'),
                      collegamento: (
                        <Link
                          to="/t/$tenantId/tracciabilita"
                          params={{ tenantId }}
                          search={{ lotto: origine.lottoId }}
                        />
                      ),
                    },
                  ]
                : [],
            ]}
            aiuto={
              <Aiuto argomento={t('simulazione')}>
                <p>{t('aiutoSimulazione')}</p>
              </Aiuto>
            }
          />
          {bloccati !== null ? <AvvisoOk>{t('bloccati', { n: bloccati })}</AvvisoOk> : null}
          {a.origine.tipo === 'materia' && a.origine.stato === 'bloccato' ? (
            <LottoBloccato
              key={a.origine.id}
              tenantId={tenantId}
              sedeId={sede.id}
              lotto={a.origine}
              sbloccabile={opera}
            />
          ) : null}
          {opera && bloccabili.length === 0 ? (
            <p className="text-sm text-neutro-600">{t('nienteDaBloccare')}</p>
          ) : null}
          <Report a={a} simulazione={simulazione} tenantId={tenantId} affiancato />
          {pannello === 'registro' && opera ? (
            <ApriNelRegistro
              tenantId={tenantId}
              sedeId={sede.id}
              origine={origine}
              onChiudi={chiudi}
            />
          ) : null}
          {pannello === 'blocco' && opera ? (
            <BloccoLotti
              tenantId={tenantId}
              sedeId={sede.id}
              lotti={bloccabili}
              onChiudi={chiudi}
              onBloccati={(n) => {
                chiudi();
                setBloccati(n);
              }}
            />
          ) : null}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
