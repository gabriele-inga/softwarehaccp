import {
  GIORNI_MASSIMI_SCADENZE_CRUSCOTTO,
  GIORNI_SCADENZE_PROPOSTI,
  leggiNumero,
  type CruscottoProduzione,
} from '@haccp/shared';
import {
  Badge,
  CampoTesto,
  classi,
  classiTabella,
  ContenitorePagina,
  ElencoRighe,
  IndicatoreStato,
  IntestazionePagina,
  Pulsante,
  type ColoreRiquadro,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import {
  Calendar,
  ChartColumn,
  Factory,
  Lock,
  Package,
  PackageOpen,
  Plus,
  TriangleAlert,
  Truck,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCruscottoProduzione } from '../../api/cruscotto-produzione.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';
import { classeCollegamentoScheda, SchedaElenco } from '../../componenti/SchedaElenco.js';
import { paginaConsentita } from '../../menu.js';
import { AvvisoOk } from '../accesso/comune.js';
import { classeCollegamentoCard, Indicatore } from '../cruscotto/Indicatori.js';
import { dataIt } from './comune-produzione.js';
import { NuovoLotto } from './NuovoLotto.js';
import { ANCORA_SOTTO_SCORTA } from './ScorteMinime.js';

/** F-408: giorni delle scadenze letti con il lettore unico; `null` se vuoto o non validi. */
export function giorniScadenze(testo: string): number | null {
  const l = leggiNumero(testo, {
    decimali: 0,
    negativi: false,
    massimo: GIORNI_MASSIMI_SCADENZE_CRUSCOTTO,
  });
  return l.ok ? l.valore : null;
}

const rotta = getRouteApi('/t/$tenantId/cruscotto-produzione');
/** Lotti in scadenza mostrati subito; gli altri a richiesta. */
const RIGHE = 8;
const giornoBreve = (g: string) => g.slice(8, 10) + '/' + g.slice(5, 7);
const numero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 });

/** Indicatori nell'ordine del lavoro; `attenzione` sono quelli che chiedono di guardare. */
const INDICATORI = [
  {
    k: 'prodottiAttivi',
    Icona: Utensils,
    colore: 'azzurro',
    to: '/t/$tenantId/impostazioni/ricette',
  },
  { k: 'lottiProdotti', Icona: Factory, colore: 'azzurro', to: '/t/$tenantId/lotti-produzione' },
  { k: 'spedizioni', Icona: Truck, colore: 'acciaio', to: '/t/$tenantId/spedizioni' },
  { k: 'lottiMateriaDisponibili', Icona: Package, colore: 'acciaio', to: '/t/$tenantId/lotti' },
  {
    k: 'richiamiAperti',
    Icona: TriangleAlert,
    colore: 'rosso',
    to: '/t/$tenantId/richiami',
    attenzione: true,
  },
  {
    k: 'lottiBloccati',
    Icona: Lock,
    colore: 'rosso',
    to: '/t/$tenantId/lotti-produzione',
    attenzione: true,
  },
] as const satisfies readonly {
  k: keyof CruscottoProduzione['indicatori'];
  Icona: LucideIcon;
  colore: ColoreRiquadro;
  to: string;
  attenzione?: true;
}[];

function Indicatori({ c, tenantId }: { c: CruscottoProduzione | undefined; tenantId: string }) {
  const { t } = useTranslation('cruscottoProduzione');
  const contesto = useQuery(queryContesto(tenantId));
  return (
    <section aria-labelledby="cp-indicatori">
      <h2 id="cp-indicatori" className="sr-only">
        {t('indicatori')}
      </h2>
      <ul aria-busy={!c} className="grid grid-cols-2 gap-2 md:gap-4 lg:grid-cols-3">
        {INDICATORI.map((i) => {
          const n = c?.indicatori[i.k] ?? 0;
          return (
            <Indicatore
              key={i.k}
              titolo={t(i.k)}
              Icona={i.Icona}
              colore={i.colore}
              inAttesa={!c}
              valore={n}
              dettaglio={
                'attenzione' in i ? (
                  <IndicatoreStato stato={n > 0 ? 'attenzione' : 'ok'} className="px-2 text-xs">
                    {n > 0 ? t('daVerificare', { n }) : t('nessuno')}
                  </IndicatoreStato>
                ) : null
              }
              collegamento={
                // Stessa regola della barra laterale: nessuna card porta dove non si può entrare.
                paginaConsentita(i.to, contesto.data) ? (
                  <Link
                    to={i.to}
                    params={{ tenantId }}
                    aria-label={t(`apri.${i.k}`)}
                    className={classeCollegamentoCard}
                  />
                ) : null
              }
            />
          );
        })}
      </ul>
    </section>
  );
}

/** Grafico a barre (una serie, nessuna legenda) con la tabella equivalente. */
function Grafico({ c }: { c: CruscottoProduzione | undefined }) {
  const { t } = useTranslation('cruscottoProduzione');
  const serie = c?.lottiAlGiorno ?? [];
  const massimo = Math.max(0, ...serie.map((g) => g.lotti));
  const totale = serie.reduce((s, g) => s + g.lotti, 0);
  const primo = serie[0]?.giorno ?? c?.dal ?? '';
  const ultimo = serie.at(-1)?.giorno ?? c?.oggi ?? '';
  return (
    <SchedaElenco titolo={t('grafico')} Icona={ChartColumn} inAttesa={!c}>
      <figure className="flex flex-col px-4 pt-5 pb-3">
        <div className="relative ml-8 h-44 md:h-52">
          {[massimo, massimo / 2, 0].map((tacca, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={classi(
                'absolute inset-x-0 border-t',
                i === 2 ? 'border-bordo-controllo/70' : 'border-dashed border-bordo-controllo/45',
              )}
              style={{ top: `${String(i * 50)}%` }}
            >
              {Number.isInteger(tacca) && (i === 2 || massimo > 0) ? (
                <span className="absolute -left-8 w-6 -translate-y-1/2 text-right text-[0.6875rem] leading-none text-neutro-500 tabular-nums">
                  {tacca}
                </span>
              ) : null}
            </span>
          ))}
          <div
            role="img"
            aria-label={t('graficoDescrizione', {
              dal: dataIt(primo),
              al: dataIt(ultimo),
              totale,
              massimo,
            })}
            className="absolute inset-0 flex items-end"
          >
            {serie.map((g) => (
              <div
                key={g.giorno}
                title={t('barra', { giorno: dataIt(g.giorno), n: g.lotti })}
                className="flex h-full flex-1 items-end justify-center rounded-t-sm hover:bg-primario/8"
              >
                <div
                  className="w-[68%] rounded-t-sm bg-linear-to-b from-dato-alto to-dato-basso"
                  style={{ height: massimo > 0 ? `${String((g.lotti / massimo) * 100)}%` : '0' }}
                />
              </div>
            ))}
          </div>
          {totale === 0 ? (
            <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-neutro-600">
              {t('nessunLottoProdotto')}
            </p>
          ) : null}
        </div>
        <figcaption className="mt-2 ml-8 flex justify-between text-[0.6875rem] leading-none text-neutro-500 tabular-nums">
          <span>{giornoBreve(primo)}</span>
          <span>{giornoBreve(ultimo)}</span>
        </figcaption>
      </figure>
      <details className="border-t border-primario/10 text-sm">
        <summary className="min-h-tocco cursor-pointer content-center px-4 font-semibold">
          {t('mostraTabella')}
        </summary>
        <table className={classiTabella.tabella}>
          <thead className={classiTabella.intestazione}>
            <tr>
              <th scope="col" className={classiTabella.cellaIntestazione}>
                {t('giorno')}
              </th>
              <th scope="col" className={classi(classiTabella.cellaIntestazione, 'text-right')}>
                {t('lotti')}
              </th>
            </tr>
          </thead>
          <tbody>
            {serie.map((g) => (
              <tr key={g.giorno} className={classiTabella.riga}>
                <td className="px-4 py-1.5 tabular-nums">{dataIt(g.giorno)}</td>
                <td className="px-4 py-1.5 text-right tabular-nums">{g.lotti}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </SchedaElenco>
  );
}

/** F-250: materie prime sotto la scorta minima (F-241), con il collegamento all'elenco. */
function SottoScorta({ c, tenantId }: { c: CruscottoProduzione | undefined; tenantId: string }) {
  const { t } = useTranslation('cruscottoProduzione');
  const quantita = (n: number, unita: string) => `${numero.format(n)} ${unita}`;
  return (
    <SchedaElenco
      titolo={t('sottoScorta')}
      Icona={PackageOpen}
      conteggio={c?.sottoScorta.length}
      inAttesa={!c}
      collegamento={
        <Link
          to="/t/$tenantId/lotti"
          params={{ tenantId }}
          hash={ANCORA_SOTTO_SCORTA}
          aria-label={t('vaiSottoScorta')}
          className={classeCollegamentoScheda}
        >
          {t('elencoSottoScorta')}
        </Link>
      }
    >
      {c?.sottoScorta.length === 0 ? (
        <p className="p-4 text-sm text-neutro-600">{t('nessunaSottoScorta')}</p>
      ) : (
        <ElencoRighe aria-label={t('sottoScorta')} className="divide-primario/10">
          {c?.sottoScorta.map((s) => (
            <li key={s.materiaPrimaId} className="flex flex-col items-start gap-1 px-4 py-2.5">
              <span className="font-semibold md:text-sm">{s.materia}</span>
              <IndicatoreStato stato="attenzione" className="px-2 text-xs">
                {t('giacenzaMinimo', {
                  giacenza: quantita(s.giacenza, s.unita),
                  minimo: quantita(s.minimo, s.unita),
                })}
              </IndicatoreStato>
              {s.lottiNonConfrontabili > 0 ? (
                <span className="text-sm text-neutro-600">
                  {t('nonConfrontabili', { count: s.lottiNonConfrontabili })}
                </span>
              ) : null}
            </li>
          ))}
        </ElencoRighe>
      )}
    </SchedaElenco>
  );
}

function Scadenze({
  c,
  giorni,
  setGiorni,
}: {
  c: CruscottoProduzione | undefined;
  giorni: string;
  setGiorni: (v: string) => void;
}) {
  const { t } = useTranslation('cruscottoProduzione');
  const id = useId();
  const [tutti, setTutti] = useState(false);
  const valido = giorniScadenze(giorni) !== null;
  const lotti = c?.inScadenza ?? [];
  return (
    <SchedaElenco
      titolo={t('scadenze')}
      Icona={Calendar}
      conteggio={valido ? lotti.length : undefined}
      inAttesa={!c}
    >
      <div className="flex flex-col gap-1 border-b border-primario/10 bg-superficie-tenue/60 px-4 py-1.5">
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          {t('giorniScadenze')}
          <CampoTesto
            type="number"
            inputMode="numeric"
            min={0}
            max={GIORNI_MASSIMI_SCADENZE_CRUSCOTTO}
            className="w-24"
            value={giorni}
            errore={!valido}
            aria-describedby={valido ? undefined : `${id}-errore`}
            onChange={(e) => {
              setGiorni(e.target.value);
            }}
          />
        </label>
        {valido ? null : (
          <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
            {t('giorniNonValidi')}
          </p>
        )}
      </div>
      {!valido ? null : lotti.length === 0 ? (
        <p className="p-4 text-sm text-neutro-600">{t('nessunaScadenza')}</p>
      ) : (
        <>
          <ElencoRighe aria-label={t('scadenze')} className="divide-primario/10">
            {(tutti ? lotti : lotti.slice(0, RIGHE)).map((l) => (
              <li key={`${l.tipo}-${l.id}`} className="flex flex-col gap-1 px-4 py-2.5">
                <span className="font-semibold [overflow-wrap:anywhere] md:text-sm">
                  {l.nome} · {l.codice}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutro-600">
                  {l.scaduto ? (
                    <IndicatoreStato stato="critico" className="px-2 text-xs">
                      {t('scaduto', { data: dataIt(l.scadenza) })}
                    </IndicatoreStato>
                  ) : (
                    <Badge>{t('scade', { data: dataIt(l.scadenza) })}</Badge>
                  )}
                  <span>{t(l.tipo)}</span>
                  <span>
                    {l.residuo === null
                      ? t('residuoNonNoto')
                      : t('residuo', {
                          quantita: `${numero.format(l.residuo)} ${l.unita ?? ''}`.trim(),
                        })}
                  </span>
                </span>
              </li>
            ))}
          </ElencoRighe>
          {lotti.length > RIGHE && !tutti ? (
            <Pulsante
              variante="fantasma"
              className="m-2 self-start"
              onClick={() => {
                setTutti(true);
              }}
            >
              {t('tuttiLotti', { n: lotti.length })}
            </Pulsante>
          ) : null}
        </>
      )}
    </SchedaElenco>
  );
}

/**
 * F-245: cruscotto di produzione e tracciabilità della sede corrente. F-270: stesso aspetto del
 * cruscotto principale (indicatori che portano alla loro pagina, grafico e schede affiancati); le
 * azioni rapide che ripetevano il menu non ci sono più, resta «Nuovo lotto».
 */
export function PaginaCruscottoProduzione() {
  const { t } = useTranslation('cruscottoProduzione');
  const { t: tLotti } = useTranslation('lottiProduzione');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const [giorni, setGiorni] = useState(String(GIORNI_SCADENZE_PROPOSTI));
  const [giorniValidi, setGiorniValidi] = useState(GIORNI_SCADENZE_PROPOSTI);
  const cruscotto = useQuery({
    ...queryCruscottoProduzione(tenantId, sede?.id ?? '', giorniValidi),
    enabled: Boolean(sede),
    placeholderData: (prima) => prima,
  });
  const aggiornaGiorni = (v: string) => {
    setGiorni(v);
    const n = giorniScadenze(v);
    if (n !== null) setGiorniValidi(n);
  };
  const [nuovo, setNuovo] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);
  const produzione = contesto.data?.permessi.produzione;
  const scrive = ['scrittura', 'gestione'].includes(produzione?.livello ?? 'nessuno');
  const c = cruscotto.data;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={
          <AzioniPagina
            aiuto={
              <Aiuto argomento={t('titolo')}>
                <p>{t('spiegazione')}</p>
              </Aiuto>
            }
          >
            {scrive && sede ? (
              <Pulsante
                onClick={() => {
                  setEsito(null);
                  setNuovo(true);
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                {t('nuovoLotto')}
              </Pulsante>
            ) : null}
          </AzioniPagina>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {cruscotto.error ? <AvvisoErrore errore={cruscotto.error} /> : null}
      {c || cruscotto.isPending ? (
        <>
          <Indicatori c={c} tenantId={tenantId} />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)] xl:items-start">
            <div className="flex min-w-0 flex-col gap-4">
              <Grafico c={c} />
              <SottoScorta c={c} tenantId={tenantId} />
            </div>
            <Scadenze c={c} giorni={giorni} setGiorni={aggiornaGiorni} />
          </div>
        </>
      ) : null}
      {nuovo && sede ? (
        <NuovoLotto
          tenantId={tenantId}
          sedeId={sede.id}
          approva={produzione?.approvazione ?? false}
          onChiudi={() => {
            setNuovo(false);
          }}
          onSalvato={(codice) => {
            setNuovo(false);
            setEsito(tLotti('salvato', { codice }));
            // Il lotto nuovo cambia i numeri di questa pagina.
            void cruscotto.refetch();
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
