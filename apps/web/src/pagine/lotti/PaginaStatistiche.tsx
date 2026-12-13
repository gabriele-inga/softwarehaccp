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
  type TipoStatistica,
} from '@haccp/shared';
import { classi, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryStatistica, urlCsvStatistica } from '../../api/statistiche.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';

const rotta = getRouteApi('/t/$tenantId/statistiche');
/** Classe aggiunta al body durante la stampa: resta visibile solo la tabella. */
const CLASSE_BODY_STAMPA = 'print:invisible';
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
const classeSelect = 'min-h-tocco rounded-md border border-bordo bg-superficie px-3';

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
        <p>{t('nessunaRiga')}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg bg-superficie shadow-scheda print:shadow-none">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead>
              <tr className="border-b border-bordo">
                {s.colonne.map((c) => (
                  <th
                    key={c.chiave}
                    scope="col"
                    className={classi('px-3 py-2 font-semibold', allineaDestra(c.formato))}
                  >
                    {c.etichetta}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.righe.map((r, i) => (
                <tr key={i} className="border-b border-bordo last:border-0">
                  {s.colonne.map((c) => (
                    <td key={c.chiave} className={classi('px-3 py-2', allineaDestra(c.formato))}>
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
                    <td key={c.chiave} className={classi('px-3 py-2', allineaDestra(c.formato))}>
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

/** F-208: statistiche della sede su un periodo, con CSV e stampa. */
export function PaginaStatistiche() {
  const { t } = useTranslation('statistiche');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const economici = contesto.data?.permessi.food_cost.livello !== 'nessuno';
  const tipi = TIPI_STATISTICHE.filter((x) => x !== 'costi' || economici);
  const [tipo, setTipo] = useState<TipoStatistica>('produzione');
  const [rapido, setRapido] = useState<PeriodoRapidoStatistiche | null>('trentaGiorni');
  const [periodo, setPeriodo] = useState(() =>
    periodoRapidoStatistiche('trentaGiorni', oggiRoma()),
  );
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
  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      <div className="flex flex-col gap-4 print:hidden">
        <p className="text-neutro-600">{t('spiegazione')}</p>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('tipo')}</span>
          <select
            className={classeSelect}
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value as TipoStatistica);
            }}
          >
            {tipi.map((x) => (
              <option key={x} value={x}>
                {t(`tipi.${x}`)}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-medium">{t('periodo')}</legend>
          <div className="flex flex-wrap gap-2">
            {PERIODI_RAPIDI_STATISTICHE.map((p) => (
              <Pulsante
                key={p}
                variante={rapido === p ? 'primario' : 'secondario'}
                aria-pressed={rapido === p}
                onClick={() => {
                  setRapido(p);
                  setPeriodo(periodoRapidoStatistiche(p, oggiRoma()));
                }}
              >
                {t(`periodi.${p}`)}
              </Pulsante>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:max-w-md">
            <Campo
              etichetta={t('dal')}
              type="date"
              value={periodo.dal}
              onChange={(e) => {
                setRapido(null);
                setPeriodo((p) => ({ ...p, dal: e.target.value }));
              }}
            />
            <Campo
              etichetta={t('al')}
              type="date"
              value={periodo.al}
              onChange={(e) => {
                setRapido(null);
                setPeriodo((p) => ({ ...p, al: e.target.value }));
              }}
            />
          </div>
        </fieldset>
        {!valido ? <p role="alert">{t('periodoNonValido')}</p> : null}
        {sede && valido ? (
          <div className="flex flex-wrap items-center gap-3">
            {/* F-237: il CSV si apre nel visualizzatore, da cui si scarica. */}
            <ApriFile
              sorgente={sorgenteUrl(intestazione, urlCsvStatistica(tenantId, sede.id, filtri))}
              className={classeLink}
            >
              {t('scaricaCsv')}
            </ApriFile>
            <Pulsante
              variante="secondario"
              onClick={() => {
                document.body.classList.add(CLASSE_BODY_STAMPA);
                try {
                  window.print();
                } finally {
                  document.body.classList.remove(CLASSE_BODY_STAMPA);
                }
              }}
            >
              {t('stampa')}
            </Pulsante>
          </div>
        ) : null}
      </div>
      {statistica.error ? <AvvisoErrore errore={statistica.error} /> : null}
      {statistica.isPending && valido ? <p aria-live="polite">{t('caricamento')}</p> : null}
      {statistica.data ? <Tabella s={statistica.data} intestazione={intestazione} /> : null}
    </ContenitorePagina>
  );
}
