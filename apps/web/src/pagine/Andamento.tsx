import { GRANULARITA_ANDAMENTO, type GranularitaAndamento } from '@haccp/shared';
import { classi, classiTabella, Scheletro, Segmenti } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAndamento } from '../api/dashboard.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import {
  indiciEtichette,
  massimoScala,
  METRICHE,
  totaleMetrica,
  tracciatoMini,
  type Metrica,
} from './cruscotto/serie.js';

function etichettaData(inizio: string, g: GranularitaAndamento): string {
  const d = new Date(`${inizio}T00:00:00Z`);
  return g === 'mese'
    ? d.toLocaleDateString('it-IT', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

interface VoceGrafico {
  inizio: string;
  valore: number | null;
}

const LARGHEZZA_MINI = 72;
const ALTEZZA_MINI = 28;

/** Mini-andamento della metrica nella sua scheda: decorativo, il valore è scritto accanto. */
function Mini({ valori, massimo }: { valori: readonly (number | null)[]; massimo: number }) {
  const { linea, area } = tracciatoMini(valori, massimo, LARGHEZZA_MINI, ALTEZZA_MINI);
  return (
    <svg
      viewBox={`0 0 ${String(LARGHEZZA_MINI)} ${String(ALTEZZA_MINI)}`}
      aria-hidden="true"
      focusable="false"
      fill="none"
      // Nelle schede strette si accorcia: il tratto resta uguale grazie a `vector-effect`.
      preserveAspectRatio="none"
      className="h-7 max-w-18 min-w-6 flex-1 overflow-visible"
    >
      {area ? <path d={area} className="fill-dato-alto/25" /> : null}
      <path
        d={linea}
        className="stroke-accento"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/**
 * Grafico a barre della metrica scelta: SVG a percentuali (senza `viewBox`, così barre e angoli
 * non si deformano a nessuna larghezza), griglia tratteggiata, etichette degli assi in HTML.
 * Il valore di un intervallo si legge passando sopra la barra o, da tastiera, con le frecce;
 * i lettori di schermo hanno il riassunto sull'immagine e la tabella dei dati sotto.
 */
function Grafico({
  metrica,
  voci,
  massimo,
  testo,
  granularita,
  anima,
}: {
  metrica: Metrica;
  voci: readonly VoceGrafico[];
  massimo: number;
  testo: (v: number | null) => string;
  granularita: GranularitaAndamento;
  /** Comparsa del pannello dopo un cambio di metrica o di raggruppamento (non all'apertura). */
  anima: boolean;
}) {
  const { t } = useTranslation('dashboard');
  const idSfumatura = useId();
  const [attivo, setAttivo] = useState<number | null>(null);
  const n = voci.length;
  const titolo = t(`andamento.metriche.${metrica}`);
  const valori = voci.map((v) => v.valore);
  const ultimo = voci.at(-1);
  const riassunto = t('andamento.riassunto', {
    ultimo: testo(ultimo ? ultimo.valore : null),
    massimo: testo(Math.max(0, ...valori.map((x) => x ?? 0))),
  });
  // Per l'indice uno 0 % è un dato (controlli previsti e non fatti): resta un segno sulla base.
  const vuoto = valori.every((v) => v === null || (metrica !== 'indice' && v === 0));
  const altezza = (v: number | null) =>
    v === null || massimo <= 0 ? 0 : (Math.min(v, massimo) / massimo) * 100;
  const conBarra = (v: number | null) => v !== null && (v > 0 || metrica === 'indice');
  const voceAttiva = attivo === null ? undefined : voci[attivo];
  const lettura = voceAttiva
    ? t('andamento.valoreDel', {
        data: etichettaData(voceAttiva.inizio, granularita),
        valore: testo(voceAttiva.valore),
      })
    : '';

  const suTasto = (e: KeyboardEvent<HTMLDivElement>) => {
    if (n === 0) return;
    const da = attivo ?? n - 1;
    const verso: Record<string, number> = {
      ArrowLeft: Math.max(0, da - 1),
      ArrowRight: Math.min(n - 1, da + 1),
      Home: 0,
      End: n - 1,
    };
    if (e.key === 'Escape') {
      setAttivo(null);
      return;
    }
    const nuovo = verso[e.key];
    if (nuovo === undefined) return;
    e.preventDefault();
    setAttivo(nuovo);
  };

  return (
    <figure
      className={classi(
        'flex flex-col px-4 pt-4',
        anima && 'animate-comparsa motion-reduce:animate-dissolvenza',
      )}
    >
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-sm font-semibold">
          {titolo}
          <span className="font-normal text-neutro-600">
            {' · '}
            {t(`andamento.intervallo.${granularita}`, { count: n })}
          </span>
        </span>
        <span className="text-xs text-neutro-600">
          {t(
            `andamento.unita.${metrica === 'indice' ? 'percentuale' : 'conteggio'}.${granularita}`,
          )}
        </span>
      </figcaption>
      <div
        role="group"
        aria-label={t('andamento.leggi', { metrica: titolo })}
        tabIndex={0}
        onKeyDown={suTasto}
        onFocus={() => {
          setAttivo((a) => a ?? (n > 0 ? n - 1 : null));
        }}
        onBlur={() => {
          setAttivo(null);
        }}
        className="relative mt-4 ml-8 h-44 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accento md:h-48"
      >
        {[massimo, massimo / 2, 0].map((tacca, i) => (
          <span
            key={tacca}
            aria-hidden="true"
            className="absolute -left-8 w-6 -translate-y-1/2 text-right text-[0.6875rem] leading-none text-neutro-500 tabular-nums"
            style={{ top: `${String(i * 50)}%` }}
          >
            {tacca}
          </span>
        ))}
        <svg
          role="img"
          aria-label={`${titolo}. ${riassunto}`}
          width="100%"
          height="100%"
          className="absolute inset-0 overflow-visible"
          onPointerLeave={() => {
            setAttivo(null);
          }}
        >
          <defs>
            <linearGradient id={idSfumatura} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="[stop-color:var(--color-dato-alto)]" />
              <stop offset="1" className="[stop-color:var(--color-dato-basso)]" />
            </linearGradient>
          </defs>
          <line
            x1="0"
            x2="100%"
            y1="0.5"
            y2="0.5"
            className="stroke-bordo-controllo/45"
            strokeDasharray="3 4"
          />
          <line
            x1="0"
            x2="100%"
            y1="50%"
            y2="50%"
            className="stroke-bordo-controllo/45"
            strokeDasharray="3 4"
          />
          <line x1="0" x2="100%" y1="100%" y2="100%" className="stroke-bordo-controllo/70" />
          {voci.map((v, i) => {
            const h = altezza(v.valore);
            const passo = 100 / n;
            // Barre larghe il 68% del loro intervallo, centrate.
            return (
              <g key={v.inizio}>
                {conBarra(v.valore) ? (
                  <rect
                    x={`${String(i * passo + passo * 0.16)}%`}
                    y={`${String(100 - Math.max(h, 1.5))}%`}
                    width={`${String(passo * 0.68)}%`}
                    height={`${String(Math.max(h, 1.5))}%`}
                    fill={`url(#${idSfumatura})`}
                    pointerEvents="none"
                    className={classi(
                      '[clip-path:inset(0_round_4px_4px_0_0)] transition-opacity duration-150 ease-uscita',
                      attivo !== null && attivo !== i && 'opacity-45',
                    )}
                  />
                ) : null}
                {/* Area sensibile più grande della barra: tutta la colonna dell'intervallo. */}
                <rect
                  data-intervallo={v.inizio}
                  x={`${String(i * passo)}%`}
                  y="0"
                  width={`${String(passo)}%`}
                  height="100%"
                  fill="transparent"
                  onPointerEnter={() => {
                    setAttivo(i);
                  }}
                  onPointerDown={() => {
                    setAttivo(i);
                  }}
                />
              </g>
            );
          })}
        </svg>
        {vuoto ? (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-neutro-600">
            {t('andamento.vuoto')}
          </p>
        ) : null}
        {voceAttiva && attivo !== null ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md bg-neutro-900 px-2 py-1 text-xs font-semibold whitespace-nowrap text-neutro-50 tabular-nums shadow-[0_8px_16px_-8px_var(--ombra-scheda)]"
            style={{
              left: `clamp(2.75rem, ${String(((attivo + 0.5) * 100) / n)}%, calc(100% - 3.5rem))`,
              bottom: `calc(${String(Math.min(altezza(voceAttiva.valore), 86))}% + 0.5rem)`,
            }}
          >
            {lettura}
          </span>
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="mt-2 ml-8 flex justify-between text-[0.6875rem] leading-none text-neutro-500 tabular-nums"
      >
        {indiciEtichette(n).map((i) => {
          const v = voci[i];
          return v ? <span key={v.inizio}>{etichettaData(v.inizio, granularita)}</span> : null;
        })}
      </div>
      <p aria-live="polite" className="sr-only">
        {lettura}
      </p>
    </figure>
  );
}

/**
 * F-074, card di analisi F-262: andamento storico della sede per giorno, settimana o mese. In
 * alto una scheda per metrica (indice di completamento, NC aperte e chiuse, valori fuori limite)
 * con il valore sull'intervallo e il mini-andamento; sotto il grafico della metrica scelta e la
 * tabella dei dati come alternativa accessibile.
 */
export function SezioneAndamento({
  tenantId,
  sedeId,
  className,
}: {
  tenantId: string;
  sedeId: string;
  className?: string;
}) {
  const { t } = useTranslation('dashboard');
  const { t: tComune } = useTranslation('comune');
  const idTitolo = useId();
  const [granularita, setGranularita] = useState<GranularitaAndamento>('giorno');
  const [metrica, setMetrica] = useState<Metrica>('indice');
  // Niente animazioni all'apertura della pagina: il pannello compare solo dopo una scelta.
  const [scelte, setScelte] = useState(0);
  const q = useQuery(queryAndamento(tenantId, sedeId, granularita));
  const serie = q.data?.serie ?? [];
  const testo = (m: Metrica) => (x: number | null) =>
    m === 'indice'
      ? x === null
        ? t('andamento.nessunControllo')
        : t('percentuale', { valore: x })
      : String(x ?? 0);
  const valoriDi = (m: Metrica) => serie.map((v) => v[m]);

  return (
    <section
      aria-labelledby={idTitolo}
      aria-busy={q.isPending}
      className={classi(
        'flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda',
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 pt-3 pb-3">
        <div className="flex min-h-8 items-center gap-2.5">
          <Activity aria-hidden="true" className="size-[1.125rem] shrink-0 text-accento" />
          <h2 id={idTitolo} className="text-titolo-scheda">
            {t('andamento.titolo')}
          </h2>
        </div>
        <Segmenti
          etichetta={t('andamento.granularita')}
          className="max-md:w-full"
          valore={granularita}
          onCambia={(g) => {
            setGranularita(g);
            setScelte((s) => s + 1);
          }}
          opzioni={GRANULARITA_ANDAMENTO.map((g) => ({
            valore: g,
            etichetta: t(`andamento.per.${g}`),
          }))}
        />
      </header>
      {q.error ? <AvvisoErrore errore={q.error} className="mx-4 mb-4" /> : null}
      {q.isPending ? (
        <div className="flex flex-col gap-4 px-4 pb-4">
          <span className="sr-only">{tComune('caricamento')}</span>
          <Scheletro className="h-16 w-full" />
          <Scheletro className="h-48 w-full" />
        </div>
      ) : null}
      {q.data && serie.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-neutro-600">{t('andamento.vuoto')}</p>
      ) : null}
      {serie.length > 0 ? (
        <>
          <div
            role="group"
            aria-label={t('andamento.metrica')}
            className="mx-3 grid grid-cols-2 gap-1 rounded-md bg-primario/8 p-1 xl:grid-cols-4"
          >
            {METRICHE.map((m) => {
              const scelta = m === metrica;
              const valori = valoriDi(m);
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={scelta}
                  onClick={() => {
                    if (m === metrica) return;
                    setMetrica(m);
                    setScelte((s) => s + 1);
                  }}
                  className={classi(
                    'flex min-h-tocco min-w-0 flex-col justify-between gap-1 rounded-[0.5625rem] px-3 py-2 text-left transition-colors duration-150 ease-uscita focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento',
                    scelta ? 'bg-superficie shadow-voce-attiva' : 'hover:bg-superficie/50',
                  )}
                >
                  <span className="text-xs leading-[1.2] font-medium text-neutro-700">
                    {t(`andamento.metriche.${m}`)}
                  </span>
                  <span className="flex items-end justify-between gap-2">
                    <span className="text-lg/6 font-[750] tracking-tight whitespace-nowrap text-neutro-900 tabular-nums">
                      {m === 'indice' && totaleMetrica(serie, m) === null
                        ? '—'
                        : testo(m)(totaleMetrica(serie, m))}
                    </span>
                    <Mini valori={valori} massimo={massimoScala(m, valori)} />
                  </span>
                </button>
              );
            })}
          </div>
          <Grafico
            key={`${metrica}-${granularita}`}
            metrica={metrica}
            voci={serie.map((v) => ({ inizio: v.inizio, valore: v[metrica] }))}
            massimo={massimoScala(metrica, valoriDi(metrica))}
            testo={testo(metrica)}
            granularita={granularita}
            anima={scelte > 0}
          />
          <p className="px-4 pt-3 pb-3 text-xs text-neutro-600">{t('andamento.definizione')}</p>
          <details className="border-t border-primario/10">
            <summary className="min-h-tocco cursor-pointer content-center px-4 text-sm font-semibold">
              {t('andamento.tabella')}
            </summary>
            <div
              className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento"
              role="region"
              aria-label={t('andamento.titolo')}
              tabIndex={0}
            >
              <table className={classiTabella.tabella}>
                <caption className="sr-only">{t('andamento.titolo')}</caption>
                <thead className={classiTabella.intestazione}>
                  <tr>
                    <th scope="col" className={classiTabella.cellaIntestazione}>
                      {t(`andamento.colonnaPeriodo.${granularita}`)}
                    </th>
                    {METRICHE.map((m) => (
                      <th
                        key={m}
                        scope="col"
                        className={classi(classiTabella.cellaIntestazione, 'text-right')}
                      >
                        {t(`andamento.metriche.${m}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {serie.map((v) => (
                    <tr key={v.inizio} className={classiTabella.riga}>
                      <th scope="row" className={classi(classiTabella.cella, 'font-normal')}>
                        {etichettaData(v.inizio, granularita)}
                      </th>
                      {METRICHE.map((m) => (
                        <td
                          key={m}
                          className={classi(classiTabella.cella, 'text-right tabular-nums')}
                        >
                          {testo(m)(v[m])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : null}
    </section>
  );
}
