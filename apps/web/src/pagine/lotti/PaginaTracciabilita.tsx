import type { PreparazioneCollegata, Tracciabilita } from '@haccp/shared';
import { classi, ContenitorePagina, ElencoRighe, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FileDown, Layers, Package, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  percorsoTracciabilita,
  queryCercaLotti,
  queryCercaPreparazioni,
  queryTracciabilita,
  type OrigineTracciabilita,
} from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { classeVoceCollegata, ContenutoVoce, ModuloRicerca } from './comune-elenco.js';

const rotta = getRouteApi('/t/$tenantId/tracciabilita');
const data = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '—');
const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });

/** Lotti ricevuti e preparazioni trovati, affiancati su desktop. */
function Risultati({
  tenantId,
  sedeId,
  cercato,
}: {
  tenantId: string;
  sedeId: string;
  cercato: string;
}) {
  const { t } = useTranslation('lotti');
  const lotti = useQuery(queryCercaLotti(tenantId, sedeId, cercato));
  const preparazioni = useQuery(queryCercaPreparazioni(tenantId, sedeId, cercato));
  const trovati = lotti.data?.lotti ?? [];
  const trovate = preparazioni.data?.preparazioni ?? [];
  if (lotti.isPending || preparazioni.isPending) return <AttesaElenco />;
  if (lotti.data?.lotti.length === 0 && preparazioni.data?.preparazioni.length === 0)
    return (
      <ElencoVuoto
        titolo={t('tracciabilita.nessunRisultato')}
        testo={t('tracciabilita.senzaRisultati')}
      />
    );
  return (
    <>
      {lotti.error ? <AvvisoErrore errore={lotti.error} /> : null}
      {preparazioni.error ? <AvvisoErrore errore={preparazioni.error} /> : null}
      <div
        className={classi(
          'grid gap-4 lg:items-start',
          trovati.length > 0 && trovate.length > 0 && 'lg:grid-cols-2',
        )}
      >
        {trovati.length > 0 ? (
          <SchedaElenco
            titolo={t('tracciabilita.lottiTrovati')}
            Icona={Package}
            conteggio={trovati.length}
            inAttesa={false}
          >
            <ElencoRighe className="divide-primario/10">
              {trovati.map((l) => (
                <li key={l.id}>
                  <Link
                    to="/t/$tenantId/tracciabilita"
                    params={{ tenantId }}
                    search={{ lotto: l.id }}
                    className={classeVoceCollegata}
                  >
                    <ContenutoVoce
                      nome={t('tracciabilita.lotto', { materia: l.materia, codice: l.codice })}
                    />
                  </Link>
                </li>
              ))}
            </ElencoRighe>
          </SchedaElenco>
        ) : null}
        {trovate.length > 0 ? (
          <SchedaElenco
            titolo={t('tracciabilita.preparazioniTrovate')}
            Icona={Layers}
            conteggio={trovate.length}
            inAttesa={false}
          >
            <ElencoRighe className="divide-primario/10">
              {trovate.map((p) => (
                <li key={p.id}>
                  <Link
                    to="/t/$tenantId/tracciabilita"
                    params={{ tenantId }}
                    search={{ preparazione: p.id }}
                    className={classeVoceCollegata}
                  >
                    <ContenutoVoce
                      nome={t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno })}
                    />
                  </Link>
                </li>
              ))}
            </ElencoRighe>
          </SchedaElenco>
        ) : null}
      </div>
    </>
  );
}

function ElencoPreparazioni({
  tenantId,
  titolo,
  voci,
  vuoto,
}: {
  tenantId: string;
  titolo: string;
  voci: readonly PreparazioneCollegata[];
  vuoto?: string;
}) {
  const { t } = useTranslation('lotti');
  if (voci.length === 0 && !vuoto) return null;
  return (
    <SchedaElenco titolo={titolo} Icona={Layers} conteggio={voci.length} inAttesa={false}>
      {voci.length === 0 ? <p className="p-4 text-sm text-neutro-600">{vuoto}</p> : null}
      <ElencoRighe className="divide-primario/10 empty:hidden">
        {voci.map((p) => (
          <li key={p.id}>
            <Link
              to="/t/$tenantId/tracciabilita"
              params={{ tenantId }}
              search={{ preparazione: p.id }}
              className={classeVoceCollegata}
            >
              <ContenutoVoce
                nome={t('tracciabilita.preparazioneCollegata', {
                  nome: p.nome,
                  lotto: p.lottoInterno,
                  data: giornoDi(p.preparataIl),
                })}
                dettaglio={t('tracciabilita.livello', { n: p.livello })}
              />
            </Link>
          </li>
        ))}
      </ElencoRighe>
    </SchedaElenco>
  );
}

/** A monte (lotti, fornitori e preparazioni usate) e a valle, affiancati su desktop. */
function Catena({ tenantId, c }: { tenantId: string; c: Tracciabilita }) {
  const { t } = useTranslation('lotti');
  const conMonte = c.aMonte.lotti.length > 0 || c.aMonte.preparazioni.length > 0;
  return (
    <div className={classi('grid gap-4 lg:items-start', conMonte && 'lg:grid-cols-2')}>
      {conMonte ? (
        <div className="flex min-w-0 flex-col gap-4">
          {c.aMonte.lotti.length > 0 ? (
            <SchedaElenco
              titolo={t('tracciabilita.aMonteLotti')}
              Icona={Package}
              conteggio={c.aMonte.lotti.length}
              inAttesa={false}
            >
              <ElencoRighe className="divide-primario/10">
                {c.aMonte.lotti.map((l) => (
                  <li key={l.id}>
                    <Link
                      to="/t/$tenantId/tracciabilita"
                      params={{ tenantId }}
                      search={{ lotto: l.id }}
                      className={classeVoceCollegata}
                    >
                      <ContenutoVoce
                        nome={t('tracciabilita.lottoCollegato', {
                          materia: l.materia,
                          codice: l.codice,
                          scadenza: data(l.scadenza),
                          fornitore: l.fornitore ?? '—',
                        })}
                        dettaglio={t('tracciabilita.livello', { n: l.livello })}
                      />
                    </Link>
                  </li>
                ))}
              </ElencoRighe>
            </SchedaElenco>
          ) : null}
          <ElencoPreparazioni
            tenantId={tenantId}
            titolo={t('tracciabilita.aMontePreparazioni')}
            voci={c.aMonte.preparazioni}
          />
        </div>
      ) : null}
      <ElencoPreparazioni
        tenantId={tenantId}
        titolo={t('tracciabilita.aValle')}
        voci={c.aValle}
        vuoto={t('tracciabilita.nessunaAValle')}
      />
    </div>
  );
}

/** Il lotto o la preparazione aperti: barra con nome e azioni, poi la catena. */
function VoceAperta({
  tenantId,
  sedeId,
  origine,
  id,
}: {
  tenantId: string;
  sedeId: string;
  origine: OrigineTracciabilita;
  id: string;
}) {
  const { t } = useTranslation('lotti');
  const { t: tAnteprima } = useTranslation('anteprima');
  const contesto = useQuery(queryContesto(tenantId));
  const catena = useQuery(queryTracciabilita(tenantId, sedeId, origine, id));
  const puoAprireNc = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.nc.livello ?? 'nessuno',
  );
  if (catena.error) return <AvvisoErrore errore={catena.error} />;
  if (!catena.data) return <AttesaElenco />;
  const c = catena.data;
  const nomeOrigine = c.lotto
    ? t('tracciabilita.lotto', { materia: c.lotto.materia, codice: c.lotto.codice })
    : c.preparazione
      ? t('opzionePreparazione', { nome: c.preparazione.nome, lotto: c.preparazione.lottoInterno })
      : '';
  return (
    <>
      <BarraStrumenti
        inizio={
          <div className="flex min-w-0 flex-col py-1 pl-3">
            <h2 className="text-titolo-scheda [overflow-wrap:anywhere]">{nomeOrigine}</h2>
            <p className="text-sm text-neutro-600">
              {c.lotto
                ? t('tracciabilita.dettaglioLotto', {
                    scadenza: data(c.lotto.scadenza),
                    fornitore: c.lotto.fornitore ?? '—',
                    ricevuto: giornoDi(c.lotto.ricevutoIl),
                  })
                : c.preparazione
                  ? t('tracciabilita.dettaglioPreparazione', {
                      data: giornoDi(c.preparazione.preparataIl),
                      operatore: c.preparazione.operatore,
                    })
                  : null}
            </p>
          </div>
        }
        azioni={[
          [
            {
              id: 'csv',
              Icona: FileDown,
              etichetta: t('tracciabilita.scarica'),
              spiegazione: t('tracciabilita.spiegazioneCsv'),
              file: sorgenteUrl(
                tAnteprima('nomi.tracciabilita'),
                `/api/v1${percorsoTracciabilita(tenantId, sedeId, origine, id)}.csv`,
              ),
            },
          ],
          puoAprireNc
            ? [
                {
                  id: 'nc',
                  Icona: TriangleAlert,
                  etichetta: t('tracciabilita.apriNc'),
                  spiegazione: t('tracciabilita.spiegazioneNc'),
                  collegamento: (
                    <Link
                      to="/t/$tenantId/nc/nuova"
                      params={{ tenantId }}
                      search={{
                        titolo: t('tracciabilita.titoloNc', {
                          lotto: c.lotto?.codice ?? c.preparazione?.lottoInterno ?? '',
                        }),
                        descrizione: t('tracciabilita.descrizioneNc', {
                          origine: nomeOrigine,
                          valle:
                            c.aValle
                              .map((p) =>
                                t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno }),
                              )
                              .join('; ') || t('tracciabilita.nessuna'),
                        }),
                      }}
                    />
                  ),
                },
              ]
            : [],
        ]}
      />
      <Catena tenantId={tenantId} c={c} />
    </>
  );
}

/**
 * F-143: ricerca di un lotto o di una preparazione e catena a monte e a valle. F-270: la ricerca
 * resta in testa e nell'URL; nome e azioni della voce aperta in una barra, catena su due colonne.
 */
export function PaginaTracciabilita() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const search = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const origine: [OrigineTracciabilita, string] | null = search.lotto
    ? ['lotti', search.lotto]
    : search.preparazione
      ? ['preparazioni', search.preparazione]
      : null;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('tracciabilita.titolo')} sottotitolo={sede?.nome} />
      {sede ? (
        <>
          <ModuloRicerca
            etichetta={t('tracciabilita.cerca')}
            azione={t('tracciabilita.bottoneCerca')}
            iniziale={search.cerca ?? ''}
            aiuto={
              <Aiuto argomento={t('tracciabilita.titolo')}>
                <p>{t('tracciabilita.spiegazione')}</p>
              </Aiuto>
            }
            onCerca={(testo) => {
              const cerca = testo.slice(0, 80);
              void navigate({ search: cerca ? { cerca } : {} });
            }}
          />
          {origine ? (
            <VoceAperta tenantId={tenantId} sedeId={sede.id} origine={origine[0]} id={origine[1]} />
          ) : search.cerca ? (
            <Risultati tenantId={tenantId} sedeId={sede.id} cercato={search.cerca} />
          ) : (
            <ElencoVuoto
              illustrazione={<IllustrazioneEtichetta className="w-20 shrink-0 md:w-24" />}
              titolo={t('tracciabilita.daCercare')}
              testo={t('tracciabilita.cheCosaSiVede')}
            />
          )}
        </>
      ) : null}
    </ContenitorePagina>
  );
}
