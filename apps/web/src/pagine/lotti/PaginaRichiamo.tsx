import type { AlberoTracciabilita, NodoMonte, NodoValle } from '@haccp/shared';
import { classi, ContenitorePagina, ElencoRighe, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, Navigate } from '@tanstack/react-router';
import {
  ArrowDownFromLine,
  ArrowUpFromLine,
  ClipboardPen,
  CookingPot,
  Factory,
  FileDown,
  Layers,
  Lock,
  Package,
  Printer,
  Truck,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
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
import { FiltroCasella } from '../../componenti/elenco/BarraStrumenti.js';
import { ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneEtichetta } from '../../componenti/illustrazioni/index.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { annida, type Ramo, type VistaAlbero } from './albero.js';
import {
  AttesaAlbero,
  ColonnaAlbero,
  ColonneAlbero,
  SceltaVista,
  TestataLotto,
  type Nodo,
} from './AlberoTracciabilita.js';
import { classeVoceCollegata, ContenutoVoce, ModuloRicerca } from './comune-elenco.js';
import { ApriNelRegistro, BloccoLotti, LottoBloccato } from './OperazioniRichiamo.js';
import { data, giornoDi, numero, quantita, Report, StatoLotto } from './ReportTracciabilita.js';

const rotta = getRouteApi('/t/$tenantId/tracciabilita/clienti');

/** Pezzi di una riga di dettaglio uniti da «·», con la prima lettera maiuscola. */
const riga = (parti: readonly (string | null | undefined | false)[]) => {
  const testo = parti.filter(Boolean).join(' · ');
  return testo ? testo.charAt(0).toUpperCase() + testo.slice(1) : undefined;
};

/**
 * Lotti ricevuti e di produzione trovati, affiancati su desktop. F-286: con un solo lotto trovato
 * si apre subito il suo albero; l'elenco serve solo quando c'è da scegliere.
 */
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
  if (!r.data) return <AttesaAlbero />;
  const { lottiMateria, lottiProduzione } = r.data;
  if (lottiMateria.length === 0 && lottiProduzione.length === 0)
    return <ElencoVuoto titolo={t('nessunRisultato')} testo={t('senzaRisultati')} />;
  const [materia] = lottiMateria;
  const [produzione] = lottiProduzione;
  if (lottiMateria.length + lottiProduzione.length === 1)
    return (
      <Navigate
        to="/t/$tenantId/tracciabilita/clienti"
        params={{ tenantId }}
        search={{
          cerca: cercato,
          ...(materia ? { lotto: materia.id } : produzione ? { produzione: produzione.id } : {}),
        }}
        replace
      />
    );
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
                  search={{ cerca: cercato, lotto: l.id }}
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
                  search={{ cerca: cercato, produzione: l.id }}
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
 * Le due colonne dell'albero. A monte i lotti consumati, annidati (un semilavorato porta sotto i
 * suoi ingredienti); a valle i lotti che lo contengono, ognuno con i clienti a cui è stato
 * spedito, e le preparazioni di cucina. Ogni voce porta alla tracciabilità di quel lotto.
 */
function Albero({
  a,
  tenantId,
  vista,
  conClienti,
  conPreparazioni,
}: {
  a: AlberoTracciabilita;
  tenantId: string;
  vista: VistaAlbero;
  /** Chi vede le spedizioni può aprire la scheda del cliente. */
  conClienti: boolean;
  /** Chi vede i registri può aprire la catena della preparazione. */
  conPreparazioni: boolean;
}) {
  const { t } = useTranslation('richiamo');
  const o = a.origine;
  const radice: Nodo = {
    chiave: 'origine',
    Icona: o.tipo === 'materia' ? Package : Factory,
    colore: 'azzurro',
    nome:
      o.tipo === 'materia'
        ? t('voceMateria', { materia: o.nome, codice: o.codice })
        : t('voceProduzione', { prodotto: o.nome, codice: o.codice }),
    dettaglio: t('lottoDiPartenza'),
    stato: <StatoLotto stato={o.stato} />,
  };

  const nodoMonte = (m: Ramo<NodoMonte>, percorso: string): Nodo => {
    const chiave = `${percorso}/${m.id}`;
    return {
      chiave,
      Icona: m.tipo === 'materia' ? Package : Factory,
      colore: m.tipo === 'materia' ? 'acciaio' : 'azzurro',
      nome:
        m.tipo === 'materia'
          ? t('voceMateria', { materia: m.nome, codice: m.codice })
          : t('voceProduzione', { prodotto: m.nome, codice: m.codice }),
      dettaglio: riga([
        m.fornitore && t('parti.fornitore', { fornitore: m.fornitore }),
        m.ricevutoIl && t('parti.ricevuto', { data: giornoDi(m.ricevutoIl) }),
        t('quantitaUsata', { quantita: numero(m.quantita), unita: m.unita ?? '' }).trim(),
      ]),
      stato: <StatoLotto stato={m.stato} />,
      collegamento: (
        <Link
          to="/t/$tenantId/tracciabilita/clienti"
          params={{ tenantId }}
          search={m.tipo === 'materia' ? { lotto: m.id } : { produzione: m.id }}
        />
      ),
      figli: m.figli.map((f) => nodoMonte(f, chiave)),
    };
  };

  const clientiDi = (lottoId: string, percorso: string): Nodo[] =>
    a.spedizioni
      .filter((s) => s.lottoProduzioneId === lottoId)
      .map((s) => ({
        chiave: `${percorso}/spedizione-${s.spedizioneId}`,
        Icona: Truck,
        colore: 'acciaio' as const,
        nome: s.cliente,
        dettaglio: riga([
          t('parti.spedito', { data: data(s.speditaIl) }),
          `${numero(s.quantita)} ${s.unita}`,
          s.documento,
          s.citta,
        ]),
        collegamento: conClienti ? (
          <Link
            to="/t/$tenantId/spedizioni/clienti"
            params={{ tenantId }}
            search={{ cerca: s.cliente }}
          />
        ) : undefined,
      }));

  const nodoValle = (v: Ramo<NodoValle>, percorso: string): Nodo => {
    const chiave = `${percorso}/${v.id}`;
    return {
      chiave,
      Icona: Factory,
      colore: 'azzurro',
      nome: t('voceProduzione', { prodotto: v.prodotto, codice: v.codice }),
      dettaglio: riga([
        t('parti.prodotto', { data: data(v.prodottoIl) }),
        v.scadenza && t('parti.scadenza', { data: data(v.scadenza) }),
      ]),
      stato: <StatoLotto stato={v.stato} />,
      collegamento: (
        <Link
          to="/t/$tenantId/tracciabilita/clienti"
          params={{ tenantId }}
          search={{ produzione: v.id }}
        />
      ),
      figli: [...v.figli.map((f) => nodoValle(f, chiave)), ...clientiDi(v.id, chiave)],
    };
  };

  const preparazioni: Nodo[] = a.preparazioni.map((p) => ({
    chiave: `preparazione-${p.id}`,
    Icona: CookingPot,
    colore: 'acciaio',
    nome: t('nodoPreparazione', { nome: p.nome, lotto: p.lottoInterno }),
    dettaglio: riga([t('parti.preparazione', { data: giornoDi(p.preparataIl) })]),
    collegamento: conPreparazioni ? (
      <Link to="/t/$tenantId/tracciabilita" params={{ tenantId }} search={{ preparazione: p.id }} />
    ) : undefined,
  }));

  return (
    <ColonneAlbero
      vista={vista}
      monte={
        <ColonnaAlbero
          titolo={t('aMonte')}
          descrizione={t('monteDescrizione')}
          Icona={ArrowUpFromLine}
          radice={{
            ...radice,
            figli: annida(a.monte, o.id).map((m) => nodoMonte(m, 'monte')),
          }}
          vuoto={
            o.tipo !== 'materia'
              ? t('nessunoAMonte')
              : o.fornitore
                ? t('materiaSenzaMonte', { fornitore: o.fornitore })
                : t('materiaSenzaFornitore')
          }
        />
      }
      valle={
        <ColonnaAlbero
          titolo={t('aValle')}
          descrizione={t('valleDescrizione')}
          Icona={ArrowDownFromLine}
          radice={{
            ...radice,
            figli: [
              ...annida(a.valle, o.id).map((v) => nodoValle(v, 'valle')),
              ...clientiDi(o.id, 'valle'),
              ...preparazioni,
            ],
          }}
          vuoto={t('valleVuota')}
        />
      }
    />
  );
}

/** I clienti a cui è arrivato il lotto, con quanto hanno ricevuto e come raggiungerli. */
function ClientiRaggiunti({ clienti }: { clienti: AlberoTracciabilita['riepilogo']['clienti'] }) {
  const { t } = useTranslation('richiamo');
  const classeRecapito =
    'rounded-sm font-medium text-accento underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';
  return (
    <SchedaElenco
      titolo={t('clientiRaggiunti')}
      Icona={Users}
      conteggio={clienti.length}
      inAttesa={false}
      className="print:hidden"
    >
      <ElencoRighe className="divide-primario/10">
        {clienti.map((c) => (
          <li
            key={c.clienteId}
            className="flex flex-col gap-0.5 px-4 py-2.5 md:flex-row md:items-baseline md:justify-between md:gap-4"
          >
            <span className="font-semibold [overflow-wrap:anywhere] md:text-sm">
              {t('voceCliente', {
                cliente: c.cliente,
                count: c.spedizioni,
                quantita: quantita(c.quantita),
              })}
            </span>
            {c.email || c.telefono || c.citta ? (
              <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm [overflow-wrap:anywhere] text-neutro-600">
                {c.email ? (
                  <a href={`mailto:${c.email}`} className={classeRecapito}>
                    {c.email}
                  </a>
                ) : null}
                {c.telefono ? (
                  <a href={`tel:${c.telefono.replace(/\s+/g, '')}`} className={classeRecapito}>
                    {c.telefono}
                  </a>
                ) : null}
                {c.citta}
              </span>
            ) : (
              <span className="text-sm text-neutro-600">{t('senzaContatti')}</span>
            )}
          </li>
        ))}
      </ElencoRighe>
    </SchedaElenco>
  );
}

/**
 * F-206: albero di tracciabilità di un lotto fino ai clienti, simulazione di richiamo e blocco.
 * F-270: la ricerca resta in testa e nell'URL; «Apri nel registro» (F-244) e «Blocca i lotti
 * coinvolti» aprono il pannello laterale. F-286: scheda del lotto con stato, azioni e numeri di
 * riepilogo, poi «a monte» e «a valle» affiancati come alberi e i clienti con i recapiti; il
 * report con le firme è quello che si stampa.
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
  const [vista, setVista] = useState<VistaAlbero>('tutto');
  const [pannello, setPannello] = useState<'registro' | 'blocco' | null>(null);
  const [bloccati, setBloccati] = useState<number | null>(null);
  // Il report con le firme esiste solo mentre si stampa: a schermo c'è l'albero.
  const [inStampa, setInStampa] = useState(false);
  const permessi = contesto.data?.permessi;
  const approva = permessi?.richiami.approvazione ?? false;
  const vede = (livello: string | undefined) => livello !== undefined && livello !== 'nessuno';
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
  const stampa = () => {
    flushSync(() => {
      setInStampa(true);
    });
    // Sul telefono la finestra di stampa si apre dopo: il report resta finché non si chiude.
    window.addEventListener(
      'afterprint',
      () => {
        setInStampa(false);
      },
      { once: true },
    );
    stampaSola();
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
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
            accanto={a ? <SceltaVista vista={vista} onCambia={setVista} /> : null}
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
      {origine && albero.isPending ? <AttesaAlbero /> : null}
      {a && sede && origine ? (
        <>
          <TestataLotto
            Icona={a.origine.tipo === 'materia' ? Package : Factory}
            titolo={
              a.origine.tipo === 'materia'
                ? t('voceMateria', { materia: a.origine.nome, codice: a.origine.codice })
                : t('voceProduzione', { prodotto: a.origine.nome, codice: a.origine.codice })
            }
            stato={<StatoLotto stato={a.origine.stato} />}
            dettaglio={
              a.origine.tipo === 'materia'
                ? t('dettaglioMateria', {
                    fornitore: a.origine.fornitore ?? '—',
                    ricevuto: giornoDi(a.origine.data),
                    scadenza: data(a.origine.scadenza),
                  })
                : t('dettaglioProduzione', {
                    data: data(a.origine.data),
                    scadenza: data(a.origine.scadenza),
                  })
            }
            azioni={[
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
                onScegli: stampa,
              },
              ...('lottoId' in origine && vede(permessi?.registri.livello)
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
                : []),
            ]}
            etichettaNumeri={t('riepilogoLotto')}
            numeri={[
              {
                id: 'lotti',
                valore: numero(a.riepilogo.lotti.length),
                etichetta: t('numeri.lotti', { count: a.riepilogo.lotti.length }),
              },
              {
                id: 'clienti',
                valore: numero(a.riepilogo.clienti.length),
                etichetta: t('numeri.clienti', { count: a.riepilogo.clienti.length }),
              },
              {
                id: 'fornitori',
                valore: numero(a.riepilogo.fornitori.length),
                etichetta: t('numeri.fornitori', { count: a.riepilogo.fornitori.length }),
              },
              {
                id: 'spedita',
                valore:
                  a.riepilogo.quantitaSpedita.length > 0
                    ? quantita(a.riepilogo.quantitaSpedita)
                    : '—',
                etichetta: t('numeri.spedita'),
              },
            ]}
            piede={
              <>
                <div className="flex items-center gap-1">
                  <FiltroCasella
                    etichetta={t('simulazione')}
                    attivo={simulazione}
                    onCambia={setSimulazione}
                  />
                  <Aiuto argomento={t('simulazione')}>
                    <p>{t('aiutoSimulazione')}</p>
                  </Aiuto>
                </div>
                {opera ? (
                  <div className="flex flex-wrap items-center gap-2 py-1">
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
                  </div>
                ) : null}
              </>
            }
          />
          {simulazione ? (
            <p
              role="note"
              className="rounded-lg border-2 border-dashed border-tono-attenzione p-3 text-center font-bold text-tono-attenzione print:hidden"
            >
              {t('bannerSimulazione')}
            </p>
          ) : null}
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
            <p className="text-sm text-neutro-600 print:hidden">{t('nienteDaBloccare')}</p>
          ) : null}
          <Albero
            a={a}
            tenantId={tenantId}
            vista={vista}
            conClienti={vede(permessi?.spedizioni.livello)}
            conPreparazioni={vede(permessi?.registri.livello)}
          />
          {vista !== 'monte' && a.riepilogo.clienti.length > 0 ? (
            <ClientiRaggiunti clienti={a.riepilogo.clienti} />
          ) : null}
          {inStampa ? (
            <div className="hidden print:block">
              <Report a={a} simulazione={simulazione} tenantId={tenantId} />
            </div>
          ) : null}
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
