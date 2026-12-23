import {
  ESITI_MANUALI_ANALISI,
  esitoComplessivoAnalisi,
  valutaRisultatoAnalisi,
  type DatiRisultatoAnalisi,
  type EsitoAnalisi,
  type EsitoAnalisiRegistrato,
  type EsitoManualeAnalisi,
  type ParametroAnalisi,
  type RisultatoAnalisi,
  type SchedaVoceAnalisi,
  dataLocale,
} from '@haccp/shared';
import {
  Avviso,
  Badge,
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FlaskConical, Microscope, Pencil, Plus } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  querySchedaVoceAnalisi,
  useModificaVoceAnalisi,
  useNcEsitoAnalisi,
  useNuovoEsitoAnalisi,
  useValutazioneEsitoAnalisi,
} from '../../api/analisi.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AttesaDettaglio,
  Dato,
  DueColonne,
  Riepilogo,
  RigaDettaglio,
  VuotoDettaglio,
} from '../../componenti/dettaglio/Dettaglio.js';
import { Indietro } from '../../componenti/elenco/Indietro.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CellaVuota } from '../../componenti/elenco/TabellaElenco.js';
import { useNumeri } from '../../componenti/numeri.js';
import { SchedaElenco } from '../../componenti/SchedaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { CampoAllegato, LinkAllegato } from '../compila/CampoAllegato.js';
import { dataIt } from '../documenti/comune.js';
import { numeroDa, numeroIt } from '../strumenti/comune.js';
import { BadgeEsito, BadgeStatoVoce, testoCriterio, TONO_ESITO } from './comune.js';
import { ModuloVoceAnalisi } from './ModuloVoceAnalisi.js';

const rotta = getRouteApi('/t/$tenantId/analisi/$sedeId/$voceId');
const classeCampo = classiControllo();
// F-334: il giorno di oggi in Italia, non in UTC (tra mezzanotte e l'una/le due cambia).
const oggi = () => dataLocale(new Date());
const scrive = (livello: string | undefined) => ['scrittura', 'gestione'].includes(livello ?? '');

/** Risultato di un parametro in compilazione (testi come digitati). */
interface Compilato {
  analizzato: boolean;
  valore: string;
  minoreDi: boolean;
  rilevato: '' | 'no' | 'si';
  testo: string;
  esito: '' | EsitoManualeAnalisi;
}
const VUOTO: Compilato = {
  analizzato: true,
  valore: '',
  minoreDi: false,
  rilevato: '',
  testo: '',
  esito: '',
};

/** Dati del risultato e suo esito (calcolato o a mano); `null` se il valore non è valido. */
function risultatoDa(p: ParametroAnalisi, c: Compilato) {
  const valore = numeroDa(c.valore, { negativi: false });
  if (valore !== null && (!Number.isFinite(valore) || valore < 0)) return null;
  const rilevato = c.rilevato === '' ? null : c.rilevato === 'si';
  const calcolato = valutaRisultatoAnalisi(p.criterio, {
    valore,
    minoreDi: c.minoreDi,
    rilevato,
  });
  const dati: DatiRisultatoAnalisi = {
    parametroId: p.id,
    valore,
    minoreDi: c.minoreDi,
    rilevato,
    testo: c.testo,
    ...(calcolato || !c.esito ? {} : { esito: c.esito }),
  };
  const esito: EsitoAnalisi = calcolato ?? (c.esito || 'da_valutare');
  return { dati, calcolato, esito };
}

function RisultatoParametro({
  p,
  c,
  onCambia,
}: {
  p: ParametroAnalisi;
  c: Compilato;
  onCambia: (c: Compilato) => void;
}) {
  const { t } = useTranslation('analisi');
  const id = useId();
  const cambia = (campi: Partial<Compilato>) => {
    onCambia({ ...c, ...campi });
  };
  const r = risultatoDa(p, c);
  const erroreValore = useNumeri().leggi(c.valore, { negativi: false }).errore;
  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-bordo p-3">
      <legend className="px-1 font-medium">
        {p.nome} · {testoCriterio(t, p.criterio)}
      </legend>
      <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
        <input
          type="checkbox"
          className="size-5"
          checked={c.analizzato}
          onChange={(e) => {
            cambia({ analizzato: e.target.checked });
          }}
        />
        <span>{t('analizzato')}</span>
      </label>
      {c.analizzato ? (
        <>
          {p.criterio?.tipo === 'assenza' ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-rilevato`} className="font-medium md:text-sm">
                {t('ricerca')}
              </label>
              <select
                id={`${id}-rilevato`}
                className={classeCampo}
                value={c.rilevato}
                onChange={(e) => {
                  cambia({ rilevato: e.target.value as Compilato['rilevato'] });
                }}
              >
                <option value="">—</option>
                <option value="no">{t('rilevato.no')}</option>
                <option value="si">{t('rilevato.si')}</option>
              </select>
            </div>
          ) : (
            <>
              <Campo
                etichetta={
                  p.criterio?.tipo === 'limite'
                    ? t('valore', { unita: p.criterio.unita })
                    : t('valoreSenzaUnita')
                }
                inputMode="decimal"
                value={c.valore}
                maxLength={20}
                errori={erroreValore ? [erroreValore] : undefined}
                onChange={(e) => {
                  cambia({ valore: e.target.value });
                }}
              />
              <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={c.minoreDi}
                  onChange={(e) => {
                    cambia({ minoreDi: e.target.checked });
                  }}
                />
                <span>{t('minoreDi')}</span>
              </label>
            </>
          )}
          <Campo
            etichetta={t('testoReferto')}
            value={c.testo}
            maxLength={120}
            onChange={(e) => {
              cambia({ testo: e.target.value });
            }}
          />
          {r?.calcolato ? (
            <p role="status" className="text-sm font-medium">
              {t('esitoCalcolato', { esito: t(`esiti.${r.calcolato}`) })}
            </p>
          ) : (
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-esito`} className="font-medium md:text-sm">
                {t('esitoManuale')}
              </label>
              <select
                id={`${id}-esito`}
                className={classeCampo}
                value={c.esito}
                onChange={(e) => {
                  cambia({ esito: e.target.value as Compilato['esito'] });
                }}
              >
                <option value="">{t('lasciaDaValutare')}</option>
                {ESITI_MANUALI_ANALISI.map((v) => (
                  <option key={v} value={v}>
                    {t(`esiti.${v}`)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </>
      ) : null}
    </fieldset>
  );
}

/**
 * Esito di un campionamento, nel pannello laterale (F-270): a sinistra i dati del referto, a destra
 * i risultati parametro per parametro.
 */
function NuovoEsito({
  tenantId,
  scheda,
  puoAprireNc,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  puoAprireNc: boolean;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('analisi');
  const id = useId();
  const registra = useNuovoEsitoAnalisi(tenantId, scheda.sedeId, scheda.id);
  const [campionatoIl, setCampionatoIl] = useState(oggi);
  const [laboratorio, setLaboratorio] = useState(scheda.laboratorio ?? '');
  const [numeroReferto, setNumeroReferto] = useState('');
  const [refertoIl, setRefertoIl] = useState('');
  const [referti, setReferti] = useState<string[]>([]);
  const [compilati, setCompilati] = useState<Record<string, Compilato>>({});
  const [note, setNote] = useState('');
  const [apriNc, setApriNc] = useState(true);
  const [tentato, setTentato] = useState(false);

  const di = (p: ParametroAnalisi) => compilati[p.id] ?? VUOTO;
  const analizzati = scheda.parametri.filter((p) => di(p).analizzato);
  const risultati = analizzati.map((p) => risultatoDa(p, di(p)));
  const validi = risultati.every((r) => r !== null);
  const complessivo =
    analizzati.length > 0 && validi
      ? esitoComplessivoAnalisi(risultati.map((r) => r?.esito ?? 'da_valutare'))
      : null;
  const valido =
    campionatoIl !== '' && laboratorio.trim() !== '' && analizzati.length > 0 && validi;

  function invia() {
    setTentato(true);
    if (!valido) return;
    registra.mutate(
      {
        campionatoIl,
        laboratorio: laboratorio.trim(),
        numeroReferto,
        refertoIl: refertoIl || null,
        referti,
        risultati: risultati.flatMap((r) => (r ? [r.dati] : [])),
        note,
        apriNc: complessivo === 'non_soddisfacente' && puoAprireNc && apriNc,
      },
      { onSuccess: onSalvato },
    );
  }

  return (
    <PannelloModulo
      titolo={t('nuovoEsito')}
      descrizione={scheda.nome}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('registra')}
      azioneInCorso={t('salvataggio')}
      inCorso={registra.isPending}
      avviso={
        <>
          {complessivo ? (
            <Avviso
              tono={TONO_ESITO[complessivo] === 'successo' ? 'successo' : 'attenzione'}
              role="status"
            >
              <p>{t('complessivo', { esito: t(`esiti.${complessivo}`) })}</p>
            </Avviso>
          ) : null}
          {complessivo === 'non_soddisfacente' && puoAprireNc ? (
            <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
              <input
                type="checkbox"
                className="size-5"
                checked={apriNc}
                onChange={(e) => {
                  setApriNc(e.target.checked);
                }}
              />
              <span>{t('apriNc')}</span>
            </label>
          ) : null}
          {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
          {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
        </>
      }
    >
      <div className="grid gap-x-6 gap-y-5 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <Campo
            etichetta={t('campionatoIl')}
            type="date"
            max={oggi()}
            value={campionatoIl}
            errori={tentato && campionatoIl === '' ? [t('obbligatorio')] : undefined}
            onChange={(e) => {
              setCampionatoIl(e.target.value);
            }}
          />
          <Campo
            etichetta={t('laboratorioEsito')}
            value={laboratorio}
            maxLength={200}
            errori={tentato && !laboratorio.trim() ? [t('obbligatorio')] : undefined}
            onChange={(e) => {
              setLaboratorio(e.target.value);
            }}
          />
          <Campo
            etichetta={t('numeroReferto')}
            value={numeroReferto}
            maxLength={80}
            onChange={(e) => {
              setNumeroReferto(e.target.value);
            }}
          />
          <Campo
            etichetta={t('refertoIl')}
            type="date"
            min={campionatoIl}
            value={refertoIl}
            onChange={(e) => {
              setRefertoIl(e.target.value);
            }}
          />
          <CampoAllegato
            tenantId={tenantId}
            sedeId={scheda.sedeId}
            etichetta={t('referti')}
            valore={referti}
            onValore={setReferti}
            funzionalita="registri"
          />
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-note`} className="font-medium md:text-sm">
              {t('note')}
            </label>
            <textarea
              id={`${id}-note`}
              rows={2}
              maxLength={2000}
              className={classeCampo}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
              }}
            />
          </div>
        </div>
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-1 font-medium md:text-sm">{t('risultati')}</legend>
          {scheda.parametri.map((p) => (
            <RisultatoParametro
              key={p.id}
              p={p}
              c={di(p)}
              onCambia={(c) => {
                setCompilati((x) => ({ ...x, [p.id]: c }));
              }}
            />
          ))}
          {tentato && analizzati.length === 0 ? (
            <p className="text-sm font-medium text-tono-critico">{t('nessunRisultato')}</p>
          ) : null}
        </fieldset>
      </div>
    </PannelloModulo>
  );
}

/** Completa la valutazione dei parametri "da valutare" di un esito, nel pannello (F-270). */
function Valutazione({
  tenantId,
  scheda,
  esito,
  puoAprireNc,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  esito: EsitoAnalisiRegistrato;
  puoAprireNc: boolean;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('analisi');
  const id = useId();
  const valuta = useValutazioneEsitoAnalisi(tenantId, scheda.sedeId, scheda.id);
  const daValutare = esito.risultati.filter((r) => r.esito === 'da_valutare');
  const [scelte, setScelte] = useState<Record<string, EsitoManualeAnalisi | ''>>({});
  const [apriNc, setApriNc] = useState(true);
  const [tentato, setTentato] = useState(false);
  const completo = daValutare.every((r) => scelte[r.parametroId]);
  const nonSoddisfacente =
    esito.risultati.some((r) => r.esito === 'non_soddisfacente') ||
    Object.values(scelte).includes('non_soddisfacente');

  function invia() {
    setTentato(true);
    if (!completo) return;
    valuta.mutate(
      {
        esitoId: esito.id,
        risultati: daValutare.map((r) => ({
          parametroId: r.parametroId,
          esito: scelte[r.parametroId] || 'soddisfacente',
        })),
        apriNc: nonSoddisfacente && puoAprireNc && apriNc,
      },
      { onSuccess: onSalvata },
    );
  }

  return (
    <PannelloModulo
      titolo={t('valutazione')}
      descrizione={t('dettaglioEsito', {
        data: dataIt(esito.campionatoIl),
        laboratorio: esito.laboratorio,
      })}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salvaValutazione')}
      azioneInCorso={t('salvataggio')}
      inCorso={valuta.isPending}
      avviso={valuta.error ? <AvvisoErrore errore={valuta.error} /> : null}
    >
      {daValutare.map((r) => {
        const manca = tentato && !scelte[r.parametroId];
        const idCampo = `${id}-${r.parametroId}`;
        return (
          <div key={r.parametroId} className="flex flex-col gap-1">
            <label htmlFor={idCampo} className="font-medium md:text-sm">
              {r.nome}
            </label>
            <select
              id={idCampo}
              className={classeCampo}
              value={scelte[r.parametroId] ?? ''}
              aria-invalid={manca || undefined}
              aria-describedby={manca ? `${idCampo}-errore` : undefined}
              onChange={(e) => {
                setScelte((s) => ({
                  ...s,
                  [r.parametroId]: e.target.value as EsitoManualeAnalisi | '',
                }));
              }}
            >
              <option value="">—</option>
              {ESITI_MANUALI_ANALISI.map((v) => (
                <option key={v} value={v}>
                  {t(`esiti.${v}`)}
                </option>
              ))}
            </select>
            {manca ? (
              <p id={`${idCampo}-errore`} className="text-sm font-medium text-tono-critico">
                {t('obbligatorio')}
              </p>
            ) : null}
          </div>
        );
      })}
      {nonSoddisfacente && puoAprireNc ? (
        <label className="flex min-h-tocco items-center gap-3 md:min-h-9">
          <input
            type="checkbox"
            className="size-5"
            checked={apriNc}
            onChange={(e) => {
              setApriNc(e.target.checked);
            }}
          />
          <span>{t('apriNc')}</span>
        </label>
      ) : null}
    </PannelloModulo>
  );
}

function testoRisultato(t: ReturnType<typeof useTranslation<'analisi'>>['t'], r: RisultatoAnalisi) {
  const valore =
    r.testo ??
    (r.rilevato !== null
      ? t(`rilevatoTesto.${r.rilevato ? 'si' : 'no'}`)
      : r.valore !== null
        ? `${r.minoreDi ? '< ' : ''}${numeroIt(r.valore)}${r.criterio?.tipo === 'limite' ? ` ${r.criterio.unita}` : ''}`
        : '—');
  return [
    t('risultato', { nome: r.nome, valore, esito: t(`esiti.${r.esito}`) }),
    r.manuale ? t('risultatoManuale') : null,
  ]
    .filter(Boolean)
    .join(' ');
}

function RigaEsito({
  tenantId,
  scheda,
  esito,
  puoAprireNc,
  onValuta,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  esito: EsitoAnalisiRegistrato;
  puoAprireNc: boolean;
  /** Apre la valutazione dei parametri rimasti da valutare; assente a chi non può farla. */
  onValuta?: (() => void) | undefined;
}) {
  const { t } = useTranslation('analisi');
  const nc = useNcEsitoAnalisi(tenantId, scheda.sedeId, scheda.id);
  const ncId = esito.ncId ?? nc.data?.ncId ?? null;
  const chiedeNc = !ncId && esito.esito === 'non_soddisfacente' && puoAprireNc;
  const chiedeValutazione = esito.esito === 'da_valutare' && onValuta !== undefined;
  return (
    <RigaDettaglio
      titolo={[
        t('dettaglioEsito', { data: dataIt(esito.campionatoIl), laboratorio: esito.laboratorio }),
        esito.numeroReferto ? t('refertoNumero', { numero: esito.numeroReferto }) : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      stato={<BadgeEsito esito={esito.esito} />}
    >
      <ul className="flex flex-col gap-0.5 text-sm">
        {esito.risultati.map((r) => (
          <li
            key={r.parametroId}
            className={r.esito === 'non_soddisfacente' ? 'font-medium text-tono-critico' : ''}
          >
            {testoRisultato(t, r)}
          </li>
        ))}
      </ul>
      {esito.valutatoIl ? (
        <span className="text-sm text-neutro-600">
          {t('valutato', { data: new Date(esito.valutatoIl).toLocaleDateString('it-IT') })}
        </span>
      ) : null}
      {esito.note ? <span className="text-sm text-neutro-600">{esito.note}</span> : null}
      {esito.referti.length > 0 || ncId ? (
        <span className="flex flex-wrap gap-x-5 text-sm">
          {esito.referti.map((f, n) => (
            <LinkAllegato
              key={f}
              tenantId={tenantId}
              fileId={f}
              testo={t('refertoN', { n: n + 1 })}
            />
          ))}
          {ncId ? (
            <Link
              to="/t/$tenantId/nc/$ncId"
              params={{ tenantId, ncId }}
              className="min-h-tocco content-center font-medium text-accento hover:underline"
            >
              {t('vediNc')}
            </Link>
          ) : null}
        </span>
      ) : null}
      {chiedeNc ? (
        <Pulsante
          variante="secondario"
          className="mt-1 self-start"
          disabled={nc.isPending}
          onClick={() => {
            nc.mutate(esito.id);
          }}
        >
          {t('apriNcEsito')}
        </Pulsante>
      ) : null}
      {chiedeValutazione ? (
        <Pulsante variante="secondario" className="mt-1 self-start" onClick={onValuta}>
          {t('valuta')}
        </Pulsante>
      ) : null}
      {nc.error ? <AvvisoErrore errore={nc.error} /> : null}
    </RigaDettaglio>
  );
}

/** Dati e configurazione della voce, nel pannello laterale (F-270). */
function ModificaVoce({
  tenantId,
  scheda,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('analisi');
  const modifica = useModificaVoceAnalisi(tenantId, scheda.sedeId, scheda.id);
  return (
    <ModuloVoceAnalisi
      tenantId={tenantId}
      sedeId={scheda.sedeId}
      iniziale={scheda}
      inCorso={modifica.isPending}
      errore={modifica.error}
      testo={t('salva')}
      etichetta={t('modifica')}
      onChiudi={onChiudi}
      onSalva={(dati) => {
        modifica.mutate(dati, { onSuccess: onSalvata });
      }}
    />
  );
}

/** Riepilogo della voce: stato, scadenze, che cosa si campiona e perché. */
function RiepilogoVoce({ scheda: s, azioni }: { scheda: SchedaVoceAnalisi; azioni: ReactNode }) {
  const { t } = useTranslation('analisi');
  return (
    <Riepilogo
      stato={s.attiva ? <BadgeStatoVoce stato={s.stato} /> : <Badge>{t('disattivata')}</Badge>}
      azioni={azioni}
    >
      <Dato etichetta={t('dati.prossimo')}>
        {s.prossimoIl ? dataIt(s.prossimoIl) : <CellaVuota />}
      </Dato>
      <Dato etichetta={t('dati.intervallo')}>
        {s.intervallo
          ? t('intervalloValore', {
              ogni: s.intervallo.ogni,
              unita: t(`unitaValori.${s.intervallo.unita}`),
            })
          : t('nessunIntervallo')}
      </Dato>
      <Dato etichetta={t('dati.ultimo')} largo>
        {s.ultimoCampionamentoIl ? (
          `${dataIt(s.ultimoCampionamentoIl)}${s.ultimoEsito ? ` · ${t(`esiti.${s.ultimoEsito}`)}` : ''}`
        ) : (
          <CellaVuota />
        )}
      </Dato>
      <Dato etichetta={t('dati.matrice')} largo>
        {t(`matrici.${s.matrice}`)}
      </Dato>
      <Dato etichetta={t('dati.oggetto')} largo>
        {s.oggetto}
      </Dato>
      <Dato etichetta={t('dati.pericolo')} largo>
        {s.pericoloTesto}
      </Dato>
      {s.motivazione ? (
        <Dato etichetta={t('dati.motivazione')} largo>
          {s.motivazione}
        </Dato>
      ) : null}
      <Dato etichetta={t('dati.laboratorio')} largo>
        {s.laboratorio ?? <CellaVuota />}
      </Dato>
    </Riepilogo>
  );
}

type Pannello = { tipo: 'dati' } | { tipo: 'esito' } | { tipo: 'valutazione'; esitoId: string };

/**
 * F-222: scheda di una voce del piano di campionamento con il registro degli esiti. F-270: gli
 * esiti per primi, a destra il riepilogo con le azioni e i parametri; i moduli nel pannello.
 */
export function PaginaVoceAnalisi() {
  const { t } = useTranslation('analisi');
  const { tenantId, sedeId, voceId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery(querySchedaVoceAnalisi(tenantId, sedeId, voceId));
  const modifica = useModificaVoceAnalisi(tenantId, sedeId, voceId);
  const [pannello, setPannello] = useState<Pannello | null>(null);
  const [fatto, setFatto] = useState<Pannello['tipo'] | null>(null);
  const permessi = contesto.data?.permessi;
  const configura = scrive(permessi?.piano.livello);
  const registra = scrive(permessi?.registri.livello);
  const puoAprireNc = scrive(permessi?.nc.livello);
  const s = scheda.data;
  const daValutare =
    pannello?.tipo === 'valutazione' ? s?.esiti.find((e) => e.id === pannello.esitoId) : undefined;
  const avviso =
    s?.attiva && s.stato === 'non_soddisfacente'
      ? t('avvisoNonSoddisfacente')
      : s?.attiva && s.stato === 'da_valutare'
        ? t('avvisoDaValutare')
        : s?.attiva && s.stato === 'scaduto'
          ? t('avvisoScaduto')
          : null;

  const apri = (p: Pannello) => () => {
    setFatto(null);
    setPannello(p);
  };
  const chiudi = () => {
    setPannello(null);
  };
  const salvato = () => {
    setFatto(pannello?.tipo ?? null);
    setPannello(null);
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={s?.nome ?? '…'}
        sottotitolo={t('titolo')}
        indietro={
          <Indietro
            nome={t('torna')}
            collegamento={<Link to="/t/$tenantId/analisi" params={{ tenantId }} />}
          />
        }
        azioni={
          s?.attiva && registra ? (
            <Pulsante onClick={apri({ tipo: 'esito' })}>
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovoEsito')}
            </Pulsante>
          ) : null
        }
      />
      {fatto ? <AvvisoOk>{t(`fatto.${fatto}`)}</AvvisoOk> : null}
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}
      {scheda.isPending ? <AttesaDettaglio /> : null}
      {s ? (
        <>
          {avviso ? (
            <Avviso tono={s.stato === 'da_valutare' ? 'attenzione' : 'critico'} role="status">
              <p>{avviso}</p>
            </Avviso>
          ) : null}
          {!s.pericoloAttuale ? (
            <Avviso tono="attenzione">
              <p>{t('pericoloNonAttuale')}</p>
            </Avviso>
          ) : null}
          <DueColonne
            lato={
              <>
                <RiepilogoVoce
                  scheda={s}
                  azioni={
                    configura ? (
                      <>
                        <Pulsante
                          variante="secondario"
                          className="w-full"
                          onClick={apri({ tipo: 'dati' })}
                        >
                          <Pencil aria-hidden="true" className="size-4" />
                          {t('modifica')}
                        </Pulsante>
                        <Pulsante
                          variante="fantasma"
                          className="w-full"
                          disabled={modifica.isPending}
                          onClick={() => {
                            modifica.mutate({ attiva: !s.attiva });
                          }}
                        >
                          {s.attiva ? t('disattiva') : t('riattiva')}
                        </Pulsante>
                        {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
                      </>
                    ) : null
                  }
                />
                <SchedaElenco titolo={t('parametri')} Icona={Microscope} inAttesa={false}>
                  <ElencoRighe className="divide-primario/10">
                    {s.parametri.map((p) => (
                      <li key={p.id} className="flex flex-col px-4 py-2.5 text-sm">
                        <span className="font-semibold">{p.nome}</span>
                        <span className="[overflow-wrap:anywhere] text-neutro-600">
                          {[testoCriterio(t, p.criterio), p.metodo].filter(Boolean).join(' · ')}
                        </span>
                      </li>
                    ))}
                  </ElencoRighe>
                </SchedaElenco>
              </>
            }
          >
            <SchedaElenco
              titolo={t('esitiTitolo')}
              Icona={FlaskConical}
              conteggio={s.esiti.length}
              inAttesa={false}
            >
              {s.esiti.length === 0 ? <VuotoDettaglio>{t('nessunEsito')}</VuotoDettaglio> : null}
              <ElencoRighe className="divide-primario/10 empty:hidden">
                {s.esiti.map((e) => (
                  <RigaEsito
                    key={e.id}
                    tenantId={tenantId}
                    scheda={s}
                    esito={e}
                    puoAprireNc={puoAprireNc}
                    onValuta={configura ? apri({ tipo: 'valutazione', esitoId: e.id }) : undefined}
                  />
                ))}
              </ElencoRighe>
            </SchedaElenco>
          </DueColonne>
        </>
      ) : null}
      {s && pannello?.tipo === 'dati' ? (
        <ModificaVoce tenantId={tenantId} scheda={s} onChiudi={chiudi} onSalvata={salvato} />
      ) : null}
      {s && pannello?.tipo === 'esito' ? (
        <NuovoEsito
          tenantId={tenantId}
          scheda={s}
          puoAprireNc={puoAprireNc}
          onChiudi={chiudi}
          onSalvato={salvato}
        />
      ) : null}
      {s && daValutare ? (
        <Valutazione
          tenantId={tenantId}
          scheda={s}
          esito={daValutare}
          puoAprireNc={puoAprireNc}
          onChiudi={chiudi}
          onSalvata={salvato}
        />
      ) : null}
    </ContenitorePagina>
  );
}
