import type {
  LottoCollegato,
  NodoValle,
  PreparazioneCollegata,
  Tracciabilita,
} from '@haccp/shared';
import { classi, ContenitorePagina, ElencoRighe, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, Navigate } from '@tanstack/react-router';
import {
  ArrowDownFromLine,
  ArrowUpFromLine,
  CookingPot,
  Factory,
  FileDown,
  Layers,
  Package,
  TriangleAlert,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  percorsoTracciabilita,
  queryCercaLotti,
  queryCercaPreparazioni,
  queryTracciabilita,
  type OrigineTracciabilita,
} from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { queryAlberoTracciabilita, queryCercaLottiTracciabili } from '../../api/richiamo.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import type { Azione } from '../../componenti/elenco/azioni.js';
import { ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import type { VistaAlbero } from './albero.js';
import {
  AttesaAlbero,
  ColonnaAlbero,
  ColonneAlbero,
  SceltaVista,
  TestataLotto,
  type Nodo,
} from './AlberoTracciabilita.js';
import { classeVoceCollegata, ContenutoVoce, ModuloRicerca } from './comune-elenco.js';
import { StatoLotto } from './ReportTracciabilita.js';

const rotta = getRouteApi('/t/$tenantId/tracciabilita');
const data = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '—');
const giornoDi = (iso: string) =>
  new Date(iso).toLocaleDateString('it-IT', { timeZone: 'Europe/Rome' });
/** Pezzi di una riga di dettaglio uniti da «·», con la prima lettera maiuscola. */
const riga = (parti: readonly (string | null | undefined | false)[]) => {
  const testo = parti.filter(Boolean).join(' · ');
  return testo ? testo.charAt(0).toUpperCase() + testo.slice(1) : undefined;
};

/**
 * Lotti ricevuti, preparazioni e (F-405) lotti di produzione trovati, affiancati su desktop.
 * F-286: con una sola voce trovata si apre subito la sua catena. Un lotto di produzione si apre
 * nella tracciabilità fino ai clienti, l'unica che ne segue le spedizioni.
 */
function Risultati({
  tenantId,
  sedeId,
  cercato,
  vedeRichiami,
}: {
  tenantId: string;
  sedeId: string;
  cercato: string;
  vedeRichiami: boolean;
}) {
  const { t } = useTranslation('lotti');
  const { t: tRichiamo } = useTranslation('richiamo');
  const lotti = useQuery(queryCercaLotti(tenantId, sedeId, cercato));
  const preparazioni = useQuery(queryCercaPreparazioni(tenantId, sedeId, cercato));
  const produzione = useQuery({
    ...queryCercaLottiTracciabili(tenantId, sedeId, cercato),
    enabled: vedeRichiami,
  });
  const trovati = lotti.data?.lotti ?? [];
  const trovate = preparazioni.data?.preparazioni ?? [];
  const prodotti = produzione.data?.lottiProduzione ?? [];
  if (lotti.isPending || preparazioni.isPending || (vedeRichiami && produzione.isPending))
    return <AttesaAlbero />;
  if (trovati.length === 0 && trovate.length === 0 && prodotti.length === 0)
    return (
      <ElencoVuoto
        titolo={t('tracciabilita.nessunRisultato')}
        testo={t('tracciabilita.senzaRisultati')}
      />
    );
  const [lotto] = trovati;
  const [preparazione] = trovate;
  if (
    lotti.data &&
    preparazioni.data &&
    prodotti.length === 0 &&
    trovati.length + trovate.length === 1
  )
    return (
      <Navigate
        to="/t/$tenantId/tracciabilita"
        params={{ tenantId }}
        search={{
          cerca: cercato,
          ...(lotto ? { lotto: lotto.id } : preparazione ? { preparazione: preparazione.id } : {}),
        }}
        replace
      />
    );
  return (
    <>
      {lotti.error ? <AvvisoErrore errore={lotti.error} /> : null}
      {preparazioni.error ? <AvvisoErrore errore={preparazioni.error} /> : null}
      <div
        className={classi(
          'grid gap-4 lg:items-start',
          [trovati, trovate, prodotti].filter((x) => x.length > 0).length > 1 && 'lg:grid-cols-2',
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
                    search={{ cerca: cercato, lotto: l.id }}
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
                    search={{ cerca: cercato, preparazione: p.id }}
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
        {prodotti.length > 0 ? (
          <SchedaElenco
            titolo={tRichiamo('lottiProduzione')}
            Icona={Factory}
            conteggio={prodotti.length}
            inAttesa={false}
          >
            <ElencoRighe className="divide-primario/10">
              {prodotti.map((l) => (
                <li key={l.id}>
                  <Link
                    to="/t/$tenantId/tracciabilita/clienti"
                    params={{ tenantId }}
                    search={{ cerca: l.codice, produzione: l.id }}
                    className={classeVoceCollegata}
                  >
                    <ContenutoVoce
                      nome={tRichiamo('voceProduzione', { prodotto: l.prodotto, codice: l.codice })}
                      dettaglio={t('tracciabilita.produzioneFinoAiClienti')}
                      stato={<StatoLotto stato={l.stato} />}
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

/**
 * Le due colonne della catena: a monte i lotti (con il fornitore) e le preparazioni usate, a valle
 * le preparazioni che contengono la voce. Il server dà la distanza dall'origine (`livello`), non
 * chi discende da chi: le voci stanno tutte sotto l'origine, con il livello scritto.
 */
function Catena({
  tenantId,
  c,
  prodotti,
  nomeOrigine,
  vista,
}: {
  tenantId: string;
  c: Tracciabilita;
  /** F-405: lotti di produzione che contengono il lotto ricevuto (dall'albero fino ai clienti). */
  prodotti: readonly NodoValle[];
  nomeOrigine: string;
  vista: VistaAlbero;
}) {
  const { t } = useTranslation('lotti');
  const radice: Nodo = {
    chiave: 'origine',
    Icona: c.lotto ? Package : CookingPot,
    colore: 'azzurro',
    nome: nomeOrigine,
    dettaglio: c.lotto
      ? t('tracciabilita.lottoDiPartenza')
      : t('tracciabilita.preparazioneDiPartenza'),
  };
  const nodoLotto = (l: LottoCollegato): Nodo => ({
    chiave: `lotto-${l.id}`,
    Icona: Package,
    colore: 'acciaio',
    nome: t('tracciabilita.lotto', { materia: l.materia, codice: l.codice }),
    dettaglio: riga([
      l.fornitore && t('tracciabilita.parti.fornitore', { fornitore: l.fornitore }),
      l.scadenza && t('tracciabilita.parti.scadenza', { data: data(l.scadenza) }),
      t('tracciabilita.livello', { n: l.livello }),
    ]),
    collegamento: (
      <Link to="/t/$tenantId/tracciabilita" params={{ tenantId }} search={{ lotto: l.id }} />
    ),
  });
  const nodoPreparazione = (p: PreparazioneCollegata): Nodo => ({
    chiave: `preparazione-${p.id}`,
    Icona: CookingPot,
    colore: 'acciaio',
    nome: t('opzionePreparazione', { nome: p.nome, lotto: p.lottoInterno }),
    dettaglio: riga([
      t('tracciabilita.parti.preparata', { data: giornoDi(p.preparataIl) }),
      t('tracciabilita.livello', { n: p.livello }),
    ]),
    collegamento: (
      <Link to="/t/$tenantId/tracciabilita" params={{ tenantId }} search={{ preparazione: p.id }} />
    ),
  });
  const nodoProduzione = (l: NodoValle): Nodo => ({
    chiave: `produzione-${l.id}`,
    Icona: Factory,
    colore: 'acciaio',
    nome: t('tracciabilita.produzione', { prodotto: l.prodotto, codice: l.codice }),
    dettaglio: riga([
      t('tracciabilita.parti.prodotto', { data: data(l.prodottoIl) }),
      t('tracciabilita.livello', { n: l.livello }),
    ]),
    collegamento: (
      <Link
        to="/t/$tenantId/tracciabilita/clienti"
        params={{ tenantId }}
        search={{ cerca: l.codice, produzione: l.id }}
      />
    ),
  });
  return (
    <ColonneAlbero
      vista={vista}
      monte={
        <ColonnaAlbero
          titolo={t('tracciabilita.aMonte')}
          descrizione={t('tracciabilita.monteDescrizione')}
          Icona={ArrowUpFromLine}
          radice={{
            ...radice,
            figli: [
              ...c.aMonte.lotti.map(nodoLotto),
              ...c.aMonte.preparazioni.map(nodoPreparazione),
            ],
          }}
          vuoto={
            !c.lotto
              ? t('tracciabilita.nessunoAMonte')
              : c.lotto.fornitore
                ? t('tracciabilita.lottoSenzaMonte', { fornitore: c.lotto.fornitore })
                : t('tracciabilita.lottoSenzaFornitore')
          }
        />
      }
      valle={
        <ColonnaAlbero
          titolo={t('tracciabilita.aValleTitolo')}
          descrizione={t('tracciabilita.valleDescrizione')}
          Icona={ArrowDownFromLine}
          radice={{
            ...radice,
            figli: [...prodotti.map(nodoProduzione), ...c.aValle.map(nodoPreparazione)],
          }}
          vuoto={t('tracciabilita.nessunaAValle')}
        />
      }
    />
  );
}

/** Il lotto o la preparazione aperti: scheda con nome, azioni e numeri, poi la catena. */
function VoceAperta({
  tenantId,
  sedeId,
  origine,
  id,
  vista,
}: {
  tenantId: string;
  sedeId: string;
  origine: OrigineTracciabilita;
  id: string;
  vista: VistaAlbero;
}) {
  const { t } = useTranslation('lotti');
  const { t: tAnteprima } = useTranslation('anteprima');
  const contesto = useQuery(queryContesto(tenantId));
  const catena = useQuery(queryTracciabilita(tenantId, sedeId, origine, id));
  const permessi = contesto.data?.permessi;
  const puoAprireNc = ['scrittura', 'gestione'].includes(permessi?.nc.livello ?? 'nessuno');
  const vedeRichiami = (permessi?.richiami.livello ?? 'nessuno') !== 'nessuno';
  // F-405 (GASTRO-05): i lotti di produzione e i clienti stanno nell'albero fino ai clienti.
  const albero = useQuery({
    ...queryAlberoTracciabilita(tenantId, sedeId, { lottoId: id }),
    enabled: origine === 'lotti' && vedeRichiami,
  });
  if (catena.error) return <AvvisoErrore errore={catena.error} />;
  if (!catena.data || (albero.isPending && albero.fetchStatus !== 'idle')) return <AttesaAlbero />;
  const c = catena.data;
  const prodotti = albero.data?.valle ?? [];
  const clienti = albero.data?.riepilogo.clienti.length ?? 0;
  const nomeOrigine = c.lotto
    ? t('tracciabilita.lotto', { materia: c.lotto.materia, codice: c.lotto.codice })
    : c.preparazione
      ? t('opzionePreparazione', { nome: c.preparazione.nome, lotto: c.preparazione.lottoInterno })
      : '';
  const fornitori = new Set(
    [c.lotto?.fornitore, ...c.aMonte.lotti.map((l) => l.fornitore)].filter(Boolean),
  ).size;
  const azioni: Azione[] = [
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
    ...(c.lotto && vedeRichiami
      ? [
          {
            id: 'clienti',
            Icona: Truck,
            etichetta: t('tracciabilita.clienti'),
            spiegazione: t('tracciabilita.spiegazioneClienti'),
            collegamento: (
              <Link
                to="/t/$tenantId/tracciabilita/clienti"
                params={{ tenantId }}
                search={{ cerca: c.lotto.codice, lotto: c.lotto.id }}
              />
            ),
          },
        ]
      : []),
    ...(puoAprireNc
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
      : []),
  ];
  return (
    <>
      <TestataLotto
        Icona={c.lotto ? Package : CookingPot}
        titolo={nomeOrigine}
        dettaglio={
          c.lotto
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
              : null
        }
        azioni={azioni}
        etichettaNumeri={t('tracciabilita.riepilogo')}
        numeri={[
          ...(c.lotto
            ? []
            : [
                {
                  id: 'lotti',
                  valore: String(c.aMonte.lotti.length),
                  etichetta: t('tracciabilita.numeri.lottiMonte', {
                    count: c.aMonte.lotti.length,
                  }),
                },
              ]),
          {
            id: 'fornitori',
            valore: String(fornitori),
            etichetta: t('tracciabilita.numeri.fornitori', { count: fornitori }),
          },
          {
            id: 'valle',
            valore: String(c.aValle.length),
            etichetta: t('tracciabilita.numeri.preparazioniValle', { count: c.aValle.length }),
          },
          ...(albero.data
            ? [
                {
                  id: 'produzione',
                  valore: String(prodotti.length),
                  etichetta: t('tracciabilita.numeri.lottiProduzione', { count: prodotti.length }),
                },
                {
                  id: 'clienti',
                  valore: String(clienti),
                  etichetta: t('tracciabilita.numeri.clienti', { count: clienti }),
                },
              ]
            : []),
        ]}
      />
      {albero.error ? <AvvisoErrore errore={albero.error} /> : null}
      <Catena
        tenantId={tenantId}
        c={c}
        prodotti={prodotti}
        nomeOrigine={nomeOrigine}
        vista={vista}
      />
    </>
  );
}

/**
 * F-143: ricerca di un lotto o di una preparazione e catena a monte e a valle. F-270: la ricerca
 * resta in testa e nell'URL. F-286: scheda della voce aperta con azioni e numeri, catena su due
 * colonne ad albero e scelta di che cosa mostrare.
 */
export function PaginaTracciabilita() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const search = rotta.useSearch();
  const { sede } = useSedeCorrente(tenantId);
  const [vista, setVista] = useState<VistaAlbero>('tutto');
  const contesto = useQuery(queryContesto(tenantId));
  const vedeRichiami = (contesto.data?.permessi.richiami.livello ?? 'nessuno') !== 'nessuno';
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
            accanto={origine ? <SceltaVista vista={vista} onCambia={setVista} /> : null}
            onCerca={(testo) => {
              const cerca = testo.slice(0, 80);
              void navigate({ search: cerca ? { cerca } : {} });
            }}
          />
          {origine ? (
            <VoceAperta
              tenantId={tenantId}
              sedeId={sede.id}
              origine={origine[0]}
              id={origine[1]}
              vista={vista}
            />
          ) : search.cerca && !contesto.data ? (
            <AttesaAlbero />
          ) : search.cerca ? (
            <Risultati
              tenantId={tenantId}
              sedeId={sede.id}
              cercato={search.cerca}
              vedeRichiami={vedeRichiami}
            />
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
