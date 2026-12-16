import {
  durataLeggibile,
  PERIODI_RAPIDI_STATISTICHE,
  periodoRapidoStatistiche,
  schemaFiltriStatistiche,
  TIPI_STATISTICHE,
  type CellaStatistica,
  type FiltriStatistiche,
  type PeriodoRapidoStatistiche,
  type Statistica,
} from '@haccp/shared';
import {
  Avviso,
  CampoTesto,
  classi,
  classiTabella,
  ContenitorePagina,
  IntestazionePagina,
  SceltaInRiga,
  Segmenti,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileDown, Printer } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryStatistica, urlCsvStatistica } from '../../api/statistiche.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco, ElencoVuoto } from '../../componenti/elenco/TabellaElenco.js';
import { useSchermoTabella } from '../../componenti/useDesktop.js';
import { stampaSoloContenuto } from './comune-elenco.js';
import { ricercaStatistiche, type RicercaStatistiche } from './ricerca.js';

const rotta = getRouteApi('/t/$tenantId/statistiche');
/** Periodo mostrato all'apertura e quando si tolgono le date scelte a mano. */
const PERIODO_INIZIALE = 'trentaGiorni' satisfies PeriodoRapidoStatistiche;

const oggiRoma = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const dataIt = (g: string) => g.split('-').reverse().join('/');
const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const numero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 });

function formatta(v: CellaStatistica | undefined, formato: string): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'number') {
    if (formato === 'euro') return euro.format(v);
    if (formato === 'durata') return durataLeggibile(v);
    return numero.format(v);
  }
  return formato === 'data' ? dataIt(v) : v;
}

function Tabella({ s, intestazione }: { s: Statistica; intestazione: string }) {
  const { t } = useTranslation('statistiche');
  const allineaDestra = (formato: string) =>
    formato === 'numero' || formato === 'euro' ? 'text-right tabular-nums' : 'text-left';
  return (
    <section
      aria-label={intestazione}
      className="flex flex-col gap-2 print:visible print:absolute print:inset-x-0 print:top-0"
    >
      <h2 className="hidden font-semibold print:block">{intestazione}</h2>
      {s.valoriIncompleti ? (
        <p
          role="note"
          className="rounded-md border border-stato-attenzione bg-superficie p-3 text-sm"
        >
          {t('valoriIncompleti')}
        </p>
      ) : null}
      {s.righe.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaRiga')} testo={t('altroPeriodo')} />
      ) : (
        <div
          role="region"
          aria-label={t(`tipi.${s.tipo}`)}
          // Sul telefono la tabella scorre di lato: anche da tastiera.
          tabIndex={0}
          className="overflow-x-auto rounded-lg bg-superficie shadow-scheda focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento print:shadow-none"
        >
          <table className={classi(classiTabella.tabella, 'min-w-max')}>
            <thead className={classiTabella.intestazione}>
              <tr>
                {s.colonne.map((c) => (
                  <th
                    key={c.chiave}
                    scope="col"
                    className={classi(
                      classiTabella.cellaIntestazione,
                      'tracking-wide uppercase',
                      allineaDestra(c.formato),
                    )}
                  >
                    {c.etichetta}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.righe.map((r, i) => (
                <tr key={i} className={classi(classiTabella.riga, 'border-primario/10')}>
                  {s.colonne.map((c, n) => (
                    <td
                      key={c.chiave}
                      className={classi(
                        'px-4 py-2.5',
                        n === 0 && 'font-medium text-neutro-900',
                        allineaDestra(c.formato),
                      )}
                    >
                      {formatta(r[c.chiave], c.formato)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {s.totali ? (
              <tfoot>
                <tr className="border-t-2 border-bordo font-semibold">
                  {s.colonne.map((c, i) => (
                    <td key={c.chiave} className={classi('px-4 py-2.5', allineaDestra(c.formato))}>
                      {i === 0
                        ? t('totale')
                        : s.totali?.[c.chiave] === null
                          ? ''
                          : formatta(s.totali?.[c.chiave], c.formato)}
                    </td>
                  ))}
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      )}
    </section>
  );
}

/**
 * F-208: statistiche della sede su un periodo, con CSV e stampa. F-270: tabella a tutta larghezza;
 * la statistica e le date nella barra strumenti, i periodi rapidi accanto al titolo. Statistica e
 * periodo stanno nell'indirizzo: una pagina si può salvare tra i preferiti o mandare a un collega.
 */
export function PaginaStatistiche() {
  const { t } = useTranslation('statistiche');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const economici = contesto.data?.permessi.food_cost.livello !== 'nessuno';
  const tipi = TIPI_STATISTICHE.filter((x) => x !== 'costi' || economici);
  const navigate = rotta.useNavigate();
  // Qui anche una data a metà o cancellata; nell'indirizzo solo quelle scritte per intero.
  const [scelta, setScelta] = useState<RicercaStatistiche>(rotta.useSearch());
  const cambia = (nuova: RicercaStatistiche) => {
    setScelta(nuova);
    void navigate({ search: ricercaStatistiche({ ...nuova }), replace: true });
  };
  const tipo = tipi.find((x) => x === scelta.tipo) ?? 'produzione';
  const aMano = scelta.dal !== undefined || scelta.al !== undefined;
  const rapido = scelta.periodo ?? (aMano ? null : PERIODO_INIZIALE);
  const periodo = rapido
    ? periodoRapidoStatistiche(rapido, oggiRoma())
    : { dal: scelta.dal ?? '', al: scelta.al ?? '' };
  const filtri: FiltriStatistiche = { tipo, ...periodo };
  const valido = schemaFiltriStatistiche.safeParse(filtri).success;
  const statistica = useQuery({
    ...queryStatistica(tenantId, sede?.id ?? '', filtri),
    enabled: Boolean(sede) && valido,
  });
  const intestazione = t('intestazioneStampa', {
    titolo: t(`tipi.${tipo}`),
    sede: sede?.nome ?? '',
    dal: dataIt(periodo.dal),
    al: dataIt(periodo.al),
  });
  const scegliPeriodo = (p: PeriodoRapidoStatistiche) => {
    cambia({ tipo, periodo: p });
  };
  // Accanto al titolo dove ci stanno tutti, altrimenti su una riga propria che scorre.
  const largo = useSchermoTabella();
  const periodi = (
    <Segmenti<PeriodoRapidoStatistiche | 'aMano'>
      etichetta={t('periodo')}
      className="max-w-full self-start overflow-x-auto *:flex-none"
      // Con le date scelte a mano nessun periodo rapido è quello attivo.
      valore={rapido ?? 'aMano'}
      onCambia={(p) => {
        if (p !== 'aMano') scegliPeriodo(p);
      }}
      opzioni={PERIODI_RAPIDI_STATISTICHE.map((p) => ({
        valore: p,
        etichetta: t(`periodi.${p}`),
      }))}
    />
  );
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={largo ? periodi : null}
      />
      {largo ? null : periodi}
      <BarraStrumenti
        inizio={
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="font-medium text-neutro-700 max-xl:sr-only xl:pl-2.5">
              {t('tipo')}
            </span>
            <Selezione
              className="min-w-0 md:w-64"
              value={tipo}
              onChange={(e) => {
                const nuovo = tipi.find((x) => x === e.target.value);
                if (nuovo) cambia({ ...scelta, tipo: nuovo });
              }}
            >
              <SceltaInRiga />
              {tipi.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </Selezione>
          </label>
        }
        filtri={(['dal', 'al'] as const).map((k) => (
          <FiltroBarra key={k} etichetta={t(k)}>
            <CampoTesto
              type="date"
              className="md:w-36"
              value={periodo[k]}
              onChange={(e) => {
                cambia({ tipo, ...periodo, [k]: e.target.value });
              }}
            />
          </FiltroBarra>
        ))}
        filtriAttivi={rapido ? 0 : 1}
        onTogliFiltri={() => {
          scegliPeriodo(PERIODO_INIZIALE);
        }}
        azioni={[
          sede && valido
            ? [
                {
                  id: 'csv',
                  Icona: FileDown,
                  etichetta: t('scaricaCsv'),
                  spiegazione: t('spiegazioneCsv'),
                  // F-237: il CSV si apre nel visualizzatore, da cui si scarica.
                  file: sorgenteUrl(intestazione, urlCsvStatistica(tenantId, sede.id, filtri)),
                },
                {
                  id: 'stampa',
                  Icona: Printer,
                  etichetta: t('stampa'),
                  spiegazione: t('spiegazioneStampa'),
                  onScegli: stampaSoloContenuto,
                },
              ]
            : [],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {!valido ? (
        <Avviso tono="attenzione" role="alert">
          <p>{t('periodoNonValido')}</p>
        </Avviso>
      ) : null}
      {statistica.error ? <AvvisoErrore errore={statistica.error} /> : null}
      {statistica.isPending && valido ? <AttesaElenco /> : null}
      {statistica.data ? <Tabella s={statistica.data} intestazione={intestazione} /> : null}
    </ContenitorePagina>
  );
}
