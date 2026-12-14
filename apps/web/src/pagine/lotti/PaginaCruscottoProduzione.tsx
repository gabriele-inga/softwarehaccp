import {
  GIORNI_MASSIMI_SCADENZE_CRUSCOTTO,
  GIORNI_SCADENZE_PROPOSTI,
  type CruscottoProduzione,
} from '@haccp/shared';
import { ContenitorePagina, IndicatoreStato, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCruscottoProduzione } from '../../api/cruscotto-produzione.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { ANCORA_SOTTO_SCORTA } from './ScorteMinime.js';

const rotta = getRouteApi('/t/$tenantId/cruscotto-produzione');
const classeRiquadro = 'flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda';
const classeAzione =
  'flex min-h-tocco items-center rounded-lg bg-superficie px-4 py-2 font-medium text-accento underline shadow-scheda';
const dataIt = (g: string) => g.split('-').reverse().join('/');
const giornoBreve = (g: string) => g.slice(8, 10) + '/' + g.slice(5, 7);
const numero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 });

const ATTENZIONE = new Set(['richiamiAperti', 'lottiBloccati']);
const INDICATORI = [
  'prodottiAttivi',
  'lottiProdotti',
  'spedizioni',
  'lottiMateriaDisponibili',
  'richiamiAperti',
  'lottiBloccati',
] as const;

function Indicatori({ c }: { c: CruscottoProduzione }) {
  const { t } = useTranslation('cruscottoProduzione');
  return (
    <section aria-labelledby="cp-indicatori" className="flex flex-col gap-2">
      <h2 id="cp-indicatori" className="font-semibold">
        {t('indicatori')}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {INDICATORI.map((k) => {
          const n = c.indicatori[k];
          return (
            <li key={k} className={classeRiquadro}>
              <span className="text-sm text-neutro-600">{t(k)}</span>
              {ATTENZIONE.has(k) ? (
                <IndicatoreStato stato={n > 0 ? 'attenzione' : 'ok'} className="self-start text-lg">
                  {n > 0 ? t('daVerificare', { n }) : t('nessuno')}
                </IndicatoreStato>
              ) : (
                <span className="text-2xl font-semibold tabular-nums">{n}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Grafico a barre (una serie, nessuna legenda) con la tabella equivalente. */
function Grafico({ c }: { c: CruscottoProduzione }) {
  const { t } = useTranslation('cruscottoProduzione');
  const serie = c.lottiAlGiorno;
  const massimo = Math.max(0, ...serie.map((g) => g.lotti));
  const totale = serie.reduce((s, g) => s + g.lotti, 0);
  const primo = serie[0]?.giorno ?? c.dal;
  const ultimo = serie.at(-1)?.giorno ?? c.oggi;
  return (
    <section aria-labelledby="cp-grafico" className="flex flex-col gap-2">
      <h2 id="cp-grafico" className="font-semibold">
        {t('grafico')}
      </h2>
      <figure className={classeRiquadro}>
        <div
          role="img"
          aria-label={t('graficoDescrizione', {
            dal: dataIt(primo),
            al: dataIt(ultimo),
            totale,
            massimo,
          })}
          className="flex h-32 items-end gap-0.5 border-b border-bordo"
        >
          {serie.map((g) => (
            <div
              key={g.giorno}
              title={t('barra', { giorno: dataIt(g.giorno), n: g.lotti })}
              className="flex h-full flex-1 items-end hover:bg-superficie-tenue"
            >
              <div
                className="w-full rounded-t bg-accento"
                style={{ height: massimo > 0 ? `${String((g.lotti / massimo) * 100)}%` : '0' }}
              />
            </div>
          ))}
        </div>
        <figcaption className="flex justify-between text-xs text-neutro-600 tabular-nums">
          <span>{giornoBreve(primo)}</span>
          <span>{giornoBreve(ultimo)}</span>
        </figcaption>
        <details className="text-sm">
          <summary className="flex min-h-tocco cursor-pointer items-center font-medium">
            {t('mostraTabella')}
          </summary>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-bordo">
                <th scope="col" className="px-2 py-1 text-left font-semibold">
                  {t('giorno')}
                </th>
                <th scope="col" className="px-2 py-1 text-right font-semibold">
                  {t('lotti')}
                </th>
              </tr>
            </thead>
            <tbody>
              {serie.map((g) => (
                <tr key={g.giorno} className="border-b border-bordo last:border-0">
                  <td className="px-2 py-1">{dataIt(g.giorno)}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{g.lotti}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </figure>
    </section>
  );
}

/** F-250: materie prime sotto la scorta minima (F-241), con il collegamento all'elenco. */
function SottoScorta({ c, tenantId }: { c: CruscottoProduzione; tenantId: string }) {
  const { t } = useTranslation('cruscottoProduzione');
  const quantita = (n: number, unita: string) => `${numero.format(n)} ${unita}`;
  return (
    <section aria-labelledby="cp-sotto-scorta" className="flex flex-col gap-2">
      <h2 id="cp-sotto-scorta" className="font-semibold">
        {t('sottoScorta')}
      </h2>
      {c.sottoScorta.length === 0 ? (
        <p>{t('nessunaSottoScorta')}</p>
      ) : (
        <ul aria-label={t('sottoScorta')} className="flex flex-col gap-2">
          {c.sottoScorta.map((s) => (
            <li key={s.materiaPrimaId} className={classeRiquadro}>
              <span className="font-medium">{s.materia}</span>
              <IndicatoreStato stato="attenzione" className="self-start">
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
        </ul>
      )}
      <Link
        to="/t/$tenantId/lotti"
        params={{ tenantId }}
        hash={ANCORA_SOTTO_SCORTA}
        className={classeAzione}
      >
        {t('vaiSottoScorta')}
      </Link>
    </section>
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
  const n = Number(giorni);
  const valido =
    giorni !== '' && Number.isInteger(n) && n >= 0 && n <= GIORNI_MASSIMI_SCADENZE_CRUSCOTTO;
  return (
    <section aria-labelledby="cp-scadenze" className="flex flex-col gap-2">
      <h2 id="cp-scadenze" className="font-semibold">
        {t('scadenze')}
      </h2>
      <div className="sm:max-w-xs">
        <Campo
          etichetta={t('giorniScadenze')}
          type="number"
          inputMode="numeric"
          min={0}
          max={GIORNI_MASSIMI_SCADENZE_CRUSCOTTO}
          value={giorni}
          onChange={(e) => {
            setGiorni(e.target.value);
          }}
          errori={valido ? undefined : [t('giorniNonValidi')]}
        />
      </div>
      {c && valido ? (
        c.inScadenza.length === 0 ? (
          <p>{t('nessunaScadenza')}</p>
        ) : (
          <ul aria-label={t('scadenze')} className="flex flex-col gap-2">
            {c.inScadenza.map((l) => (
              <li key={`${l.tipo}-${l.id}`} className={classeRiquadro}>
                <span className="text-sm text-neutro-600">{t(l.tipo)}</span>
                <span className="font-medium">
                  {l.nome} · {l.codice}
                </span>
                {l.scaduto ? (
                  <IndicatoreStato stato="critico" className="self-start">
                    {t('scaduto', { data: dataIt(l.scadenza) })}
                  </IndicatoreStato>
                ) : (
                  <span>{t('scade', { data: dataIt(l.scadenza) })}</span>
                )}
                <span className="text-sm">
                  {l.residuo === null
                    ? t('residuoNonNoto')
                    : t('residuo', {
                        quantita: `${numero.format(l.residuo)} ${l.unita ?? ''}`.trim(),
                      })}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}

/** F-245: cruscotto di produzione e tracciabilità della sede corrente. */
export function PaginaCruscottoProduzione() {
  const { t } = useTranslation('cruscottoProduzione');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const [giorni, setGiorni] = useState(String(GIORNI_SCADENZE_PROPOSTI));
  const [giorniValidi, setGiorniValidi] = useState(GIORNI_SCADENZE_PROPOSTI);
  const cruscotto = useQuery({
    ...queryCruscottoProduzione(tenantId, sede?.id ?? '', giorniValidi),
    enabled: Boolean(sede),
    placeholderData: (prima) => prima,
  });
  const aggiornaGiorni = (v: string) => {
    setGiorni(v);
    const n = Number(v);
    if (v !== '' && Number.isInteger(n) && n >= 0 && n <= GIORNI_MASSIMI_SCADENZE_CRUSCOTTO)
      setGiorniValidi(n);
  };
  const c = cruscotto.data;
  const azioni = [
    ['/t/$tenantId/lotti-produzione', 'nuovoLotto'],
    ['/t/$tenantId/spedizioni', 'nuovaSpedizione'],
    ['/t/$tenantId/tracciabilita/clienti', 'tracciabilita'],
    ['/t/$tenantId/richiami', 'registroRichiami'],
    ['/t/$tenantId/lotti', 'lottiMaterie'],
    ['/t/$tenantId/statistiche', 'statistiche'],
  ] as const;
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {cruscotto.error ? <AvvisoErrore errore={cruscotto.error} /> : null}
      {cruscotto.isPending ? <p aria-live="polite">{t('caricamento')}</p> : null}
      {c ? <Indicatori c={c} /> : null}
      <section aria-labelledby="cp-azioni" className="flex flex-col gap-2">
        <h2 id="cp-azioni" className="font-semibold">
          {t('azioni')}
        </h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {azioni.map(([to, chiave]) => (
            <li key={chiave}>
              <Link to={to} params={{ tenantId }} className={classeAzione}>
                {t(chiave)}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {c ? <SottoScorta c={c} tenantId={tenantId} /> : null}
      {c ? <Grafico c={c} /> : null}
      <Scadenze c={c} giorni={giorni} setGiorni={aggiornaGiorni} />
    </ContenitorePagina>
  );
}
