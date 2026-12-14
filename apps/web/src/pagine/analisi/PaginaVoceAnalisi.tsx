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
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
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
import { InviaModulo } from '../accesso/comune.js';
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
  const valore = numeroDa(c.valore);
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
  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-bordo p-3">
      <legend className="px-1 font-medium">
        {p.nome} · {testoCriterio(t, p.criterio)}
      </legend>
      <label className="flex min-h-tocco items-center gap-3">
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
              <label htmlFor={`${id}-rilevato`} className="font-medium">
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
                onChange={(e) => {
                  cambia({ valore: e.target.value.replace(/[^\d.,]/g, '') });
                }}
              />
              <label className="flex min-h-tocco items-center gap-3">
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
              <label htmlFor={`${id}-esito`} className="font-medium">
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

function NuovoEsito({
  tenantId,
  scheda,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  puoAprireNc: boolean;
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

  function invia(e: FormEvent) {
    e.preventDefault();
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
      {
        onSuccess: () => {
          setNumeroReferto('');
          setRefertoIl('');
          setReferti([]);
          setCompilati({});
          setNote('');
          setTentato(false);
        },
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovoEsito')}
      className="flex flex-col gap-3 border-t border-bordo pt-3"
    >
      <h3 className="font-medium">{t('nuovoEsito')}</h3>
      <Campo
        etichetta={t('campionatoIl')}
        type="date"
        max={oggi()}
        value={campionatoIl}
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
      <div className="grid gap-3 sm:grid-cols-2">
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
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('risultati')}</legend>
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
      {complessivo ? (
        <Avviso
          tono={TONO_ESITO[complessivo] === 'successo' ? 'successo' : 'attenzione'}
          role="status"
        >
          <p>{t('complessivo', { esito: t(`esiti.${complessivo}`) })}</p>
        </Avviso>
      ) : null}
      {complessivo === 'non_soddisfacente' && puoAprireNc ? (
        <label className="flex min-h-tocco items-center gap-3">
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
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-note`} className="font-medium">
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
      <CampoAllegato
        tenantId={tenantId}
        sedeId={scheda.sedeId}
        etichetta={t('referti')}
        valore={referti}
        onValore={setReferti}
        funzionalita="registri"
      />
      {tentato && !valido ? <p className="text-tono-critico">{t('incompleto')}</p> : null}
      {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
      <InviaModulo
        inCorso={registra.isPending}
        testo={t('registra')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** Completa la valutazione dei parametri "da valutare" di un esito. */
function Valutazione({
  tenantId,
  scheda,
  esito,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  esito: EsitoAnalisiRegistrato;
  puoAprireNc: boolean;
}) {
  const { t } = useTranslation('analisi');
  const id = useId();
  const valuta = useValutazioneEsitoAnalisi(tenantId, scheda.sedeId, scheda.id);
  const daValutare = esito.risultati.filter((r) => r.esito === 'da_valutare');
  const [scelte, setScelte] = useState<Record<string, EsitoManualeAnalisi | ''>>({});
  const [apriNc, setApriNc] = useState(true);
  const completo = daValutare.every((r) => scelte[r.parametroId]);
  const nonSoddisfacente =
    esito.risultati.some((r) => r.esito === 'non_soddisfacente') ||
    Object.values(scelte).includes('non_soddisfacente');

  function invia(e: FormEvent) {
    e.preventDefault();
    if (!completo) return;
    valuta.mutate({
      esitoId: esito.id,
      risultati: daValutare.map((r) => ({
        parametroId: r.parametroId,
        esito: scelte[r.parametroId] || 'soddisfacente',
      })),
      apriNc: nonSoddisfacente && puoAprireNc && apriNc,
    });
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('valutazione')}
      className="mt-2 flex flex-col gap-2 rounded-lg border border-bordo p-3"
    >
      <p className="font-medium">{t('valutazione')}</p>
      {daValutare.map((r) => (
        <div key={r.parametroId} className="flex flex-col gap-1">
          <label htmlFor={`${id}-${r.parametroId}`} className="font-medium">
            {r.nome}
          </label>
          <select
            id={`${id}-${r.parametroId}`}
            className={classeCampo}
            value={scelte[r.parametroId] ?? ''}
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
        </div>
      ))}
      {nonSoddisfacente && puoAprireNc ? (
        <label className="flex min-h-tocco items-center gap-3">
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
      {valuta.error ? <AvvisoErrore errore={valuta.error} /> : null}
      <InviaModulo
        inCorso={valuta.isPending}
        testo={t('salvaValutazione')}
        testoInCorso={t('salvataggio')}
      />
    </form>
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
  puoValutare,
  puoAprireNc,
}: {
  tenantId: string;
  scheda: SchedaVoceAnalisi;
  esito: EsitoAnalisiRegistrato;
  puoValutare: boolean;
  puoAprireNc: boolean;
}) {
  const { t } = useTranslation('analisi');
  const nc = useNcEsitoAnalisi(tenantId, scheda.sedeId, scheda.id);
  const [valuta, setValuta] = useState(false);
  const ncId = esito.ncId ?? nc.data?.ncId ?? null;
  return (
    <li className="flex flex-col gap-1 px-4 py-3">
      <span className="font-medium">
        {[
          t('dettaglioEsito', { data: dataIt(esito.campionatoIl), laboratorio: esito.laboratorio }),
          esito.numeroReferto ? t('refertoNumero', { numero: esito.numeroReferto }) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <BadgeEsito esito={esito.esito} />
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
      {esito.referti.map((f, n) => (
        <LinkAllegato key={f} tenantId={tenantId} fileId={f} testo={t('refertoN', { n: n + 1 })} />
      ))}
      {ncId ? (
        <Link
          to="/t/$tenantId/nc/$ncId"
          params={{ tenantId, ncId }}
          className="min-h-tocco content-center font-medium text-accento hover:underline"
        >
          {t('vediNc')}
        </Link>
      ) : esito.esito === 'non_soddisfacente' && puoAprireNc ? (
        <Pulsante
          variante="secondario"
          className="self-start"
          disabled={nc.isPending}
          onClick={() => {
            nc.mutate(esito.id);
          }}
        >
          {t('apriNcEsito')}
        </Pulsante>
      ) : null}
      {nc.error ? <AvvisoErrore errore={nc.error} /> : null}
      {esito.esito === 'da_valutare' && puoValutare ? (
        valuta ? (
          <Valutazione
            tenantId={tenantId}
            scheda={scheda}
            esito={esito}
            puoAprireNc={puoAprireNc}
          />
        ) : (
          <Pulsante
            variante="secondario"
            className="self-start"
            onClick={() => {
              setValuta(true);
            }}
          >
            {t('valuta')}
          </Pulsante>
        )
      ) : null}
    </li>
  );
}

/** F-222: scheda di una voce del piano di campionamento con il registro degli esiti. */
export function PaginaVoceAnalisi() {
  const { t } = useTranslation('analisi');
  const { tenantId, sedeId, voceId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const scheda = useQuery(querySchedaVoceAnalisi(tenantId, sedeId, voceId));
  const modifica = useModificaVoceAnalisi(tenantId, sedeId, voceId);
  const [inModifica, setInModifica] = useState(false);
  const permessi = contesto.data?.permessi;
  const configura = scrive(permessi?.piano.livello);
  const registra = scrive(permessi?.registri.livello);
  const puoAprireNc = scrive(permessi?.nc.livello);
  const s = scheda.data;
  const avviso =
    s?.attiva && s.stato === 'non_soddisfacente'
      ? t('avvisoNonSoddisfacente')
      : s?.attiva && s.stato === 'da_valutare'
        ? t('avvisoDaValutare')
        : s?.attiva && s.stato === 'scaduto'
          ? t('avvisoScaduto')
          : null;
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={s?.nome ?? '…'} sottotitolo={t('titolo')} />
      {scheda.error ? <AvvisoErrore errore={scheda.error} /> : null}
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
          {inModifica ? (
            <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              <ModuloVoceAnalisi
                tenantId={tenantId}
                sedeId={sedeId}
                iniziale={s}
                inCorso={modifica.isPending}
                errore={modifica.error}
                testo={t('salva')}
                etichetta={t('modifica')}
                onSalva={(dati) => {
                  modifica.mutate(dati, {
                    onSuccess: () => {
                      setInModifica(false);
                    },
                  });
                }}
              />
              <Pulsante
                variante="fantasma"
                className="self-start"
                onClick={() => {
                  setInModifica(false);
                }}
              >
                {t('annulla')}
              </Pulsante>
            </section>
          ) : (
            <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
              {s.attiva ? <BadgeStatoVoce stato={s.stato} /> : <span>{t('disattivata')}</span>}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 break-words">
                <dt className="text-neutro-600">{t('dati.matrice')}:</dt>
                <dd>{t(`matrici.${s.matrice}`)}</dd>
                <dt className="text-neutro-600">{t('dati.oggetto')}:</dt>
                <dd>{s.oggetto}</dd>
                <dt className="text-neutro-600">{t('dati.pericolo')}:</dt>
                <dd>{s.pericoloTesto}</dd>
                <dt className="text-neutro-600">{t('dati.motivazione')}:</dt>
                <dd>{s.motivazione ?? '—'}</dd>
                <dt className="text-neutro-600">{t('dati.laboratorio')}:</dt>
                <dd>{s.laboratorio ?? '—'}</dd>
                <dt className="text-neutro-600">{t('dati.parametri')}:</dt>
                <dd>
                  <ul>
                    {s.parametri.map((p) => (
                      <li key={p.id}>
                        {p.nome} · {testoCriterio(t, p.criterio)}
                        {p.metodo ? ` · ${p.metodo}` : ''}
                      </li>
                    ))}
                  </ul>
                </dd>
                <dt className="text-neutro-600">{t('dati.intervallo')}:</dt>
                <dd>
                  {s.intervallo
                    ? t('intervalloValore', {
                        ogni: s.intervallo.ogni,
                        unita: t(`unitaValori.${s.intervallo.unita}`),
                      })
                    : t('nessunIntervallo')}
                </dd>
                <dt className="text-neutro-600">{t('dati.prossimo')}:</dt>
                <dd>{s.prossimoIl ? dataIt(s.prossimoIl) : '—'}</dd>
                <dt className="text-neutro-600">{t('dati.ultimo')}:</dt>
                <dd>
                  {s.ultimoCampionamentoIl
                    ? `${dataIt(s.ultimoCampionamentoIl)}${s.ultimoEsito ? ` · ${t(`esiti.${s.ultimoEsito}`)}` : ''}`
                    : '—'}
                </dd>
              </dl>
              {configura ? (
                <div className="flex flex-wrap gap-2">
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      setInModifica(true);
                    }}
                  >
                    {t('modifica')}
                  </Pulsante>
                  <Pulsante
                    variante="secondario"
                    onClick={() => {
                      modifica.mutate({ attiva: !s.attiva });
                    }}
                  >
                    {s.attiva ? t('disattiva') : t('riattiva')}
                  </Pulsante>
                </div>
              ) : null}
              {modifica.error ? <AvvisoErrore errore={modifica.error} /> : null}
            </section>
          )}
          <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
            <h2 className="text-titolo-sezione">{t('esitiTitolo')}</h2>
            {s.esiti.length === 0 ? <p className="text-neutro-600">{t('nessunEsito')}</p> : null}
            <ElencoRighe className="-mx-4 border-y border-bordo empty:hidden">
              {s.esiti.map((e) => (
                <RigaEsito
                  key={e.id}
                  tenantId={tenantId}
                  scheda={s}
                  esito={e}
                  puoValutare={configura}
                  puoAprireNc={puoAprireNc}
                />
              ))}
            </ElencoRighe>
            {registra && s.attiva ? (
              <NuovoEsito tenantId={tenantId} scheda={s} puoAprireNc={puoAprireNc} />
            ) : null}
          </section>
        </>
      ) : null}
    </ContenitorePagina>
  );
}
