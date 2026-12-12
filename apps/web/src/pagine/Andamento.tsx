import { GRANULARITA_ANDAMENTO, type Andamento, type GranularitaAndamento } from '@haccp/shared';
import { classi, classiTabella, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAndamento } from '../api/dashboard.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';

type Voce = Andamento['serie'][number];
type Metrica = 'indice' | 'ncAperte' | 'ncChiuse' | 'fuoriLimite';
const METRICHE: readonly Metrica[] = ['indice', 'ncAperte', 'ncChiuse', 'fuoriLimite'];

const LARGHEZZA = 300;
const ALTEZZA = 80;

function etichettaData(inizio: string, g: GranularitaAndamento): string {
  const d = new Date(`${inizio}T00:00:00Z`);
  return g === 'mese'
    ? d.toLocaleDateString('it-IT', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

/** Barre di una sola serie: colore unico, titolo per il passaggio del mouse, riassunto per i lettori di schermo. */
function Barre({
  titolo,
  riassunto,
  voci,
  massimo,
  testo,
  granularita,
  scala,
}: {
  scala: string;
  titolo: string;
  riassunto: string;
  voci: readonly { inizio: string; valore: number | null }[];
  massimo: number;
  testo: (v: number | null) => string;
  granularita: GranularitaAndamento;
}) {
  const passo = LARGHEZZA / Math.max(voci.length, 1);
  const larghezza = Math.max(passo - 2, 1);
  const prima = voci[0];
  const ultima = voci.at(-1);
  return (
    <figure className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">{titolo}</span>
        <span className="text-xs text-neutro-600">{scala}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${String(LARGHEZZA)} ${String(ALTEZZA + 1)}`}
        className="h-auto w-full text-accento"
        role="img"
        aria-label={`${titolo}. ${riassunto}`}
      >
        <line
          x1={0}
          x2={LARGHEZZA}
          y1={ALTEZZA + 0.5}
          y2={ALTEZZA + 0.5}
          className="stroke-bordo-controllo"
          strokeWidth={1}
        />
        {voci.map((v, i) => {
          const h = v.valore === null || massimo <= 0 ? 0 : (v.valore / massimo) * ALTEZZA;
          const x = i * passo + 1;
          return (
            <g key={v.inizio}>
              {/* Area di passaggio del mouse più grande della barra. */}
              <rect x={i * passo} y={0} width={passo} height={ALTEZZA} fill="transparent">
                <title>{`${etichettaData(v.inizio, granularita)}: ${testo(v.valore)}`}</title>
              </rect>
              {h > 0 ? (
                <path
                  d={`M${String(x)},${String(ALTEZZA)} v${String(-Math.max(h - 2, 0))} q0,-2 2,-2 h${String(larghezza - 4)} q2,0 2,2 v${String(Math.max(h - 2, 0))} z`}
                  fill="currentColor"
                  pointerEvents="none"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between text-xs text-neutro-600" aria-hidden="true">
        <span>{prima ? etichettaData(prima.inizio, granularita) : ''}</span>
        <span>{ultima ? etichettaData(ultima.inizio, granularita) : ''}</span>
      </div>
    </figure>
  );
}

/**
 * F-074: andamento storico della sede (indice di completamento, NC aperte e chiuse, fuori limite)
 * per giorno, settimana o mese; ogni grafico ha la tabella dei dati come alternativa.
 */
export function SezioneAndamento({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('dashboard');
  const [granularita, setGranularita] = useState<GranularitaAndamento>('giorno');
  const q = useQuery(queryAndamento(tenantId, sedeId, granularita));
  const serie = q.data?.serie ?? [];
  const valore = (v: Voce, m: Metrica) => v[m];
  const testo = (m: Metrica) => (x: number | null) =>
    m === 'indice'
      ? x === null
        ? t('andamento.nessunControllo')
        : t('percentuale', { valore: x })
      : String(x ?? 0);
  return (
    <section className="flex flex-col gap-3" aria-labelledby="titolo-andamento">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="titolo-andamento" className="text-titolo-sezione">
          {t('andamento.titolo')}
        </h2>
        <div role="group" aria-label={t('andamento.granularita')} className="flex gap-1">
          {GRANULARITA_ANDAMENTO.map((g) => (
            <Pulsante
              key={g}
              variante={granularita === g ? 'primario' : 'secondario'}
              aria-pressed={granularita === g}
              onClick={() => {
                setGranularita(g);
              }}
            >
              {t(`andamento.per.${g}`)}
            </Pulsante>
          ))}
        </div>
      </header>
      {q.error ? <AvvisoErrore errore={q.error} /> : null}
      {serie.length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {METRICHE.map((m) => {
              const valori = serie.map((v) => valore(v, m));
              const massimo = m === 'indice' ? 100 : Math.max(1, ...valori.map((x) => x ?? 0));
              const ultimo = serie.at(-1);
              return (
                <Barre
                  key={m}
                  titolo={t(`andamento.metriche.${m}`)}
                  riassunto={t('andamento.riassunto', {
                    ultimo: testo(m)(ultimo ? valore(ultimo, m) : null),
                    massimo: testo(m)(
                      m === 'indice' ? Math.max(...valori.map((x) => x ?? 0)) : massimo,
                    ),
                  })}
                  voci={serie.map((v) => ({ inizio: v.inizio, valore: valore(v, m) }))}
                  massimo={massimo}
                  scala={t('andamento.scala', { massimo: testo(m)(massimo) })}
                  testo={testo(m)}
                  granularita={granularita}
                />
              );
            })}
          </div>
          <details className="rounded-lg bg-superficie p-4 shadow-scheda">
            <summary className="min-h-tocco cursor-pointer content-center font-medium">
              {t('andamento.tabella')}
            </summary>
            <div
              className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-accento"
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
                          {testo(m)(valore(v, m))}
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
