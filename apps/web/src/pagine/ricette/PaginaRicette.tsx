import {
  LIVELLI_MAX_RICETTA,
  TIPI_RICETTA,
  UNITA_INGREDIENTE,
  type DettaglioRicetta,
  type MateriaPrima,
  type Ricetta,
  type RigaComposizione,
  type TipoRicetta,
  type UnitaIngrediente,
} from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { queryMateriePrime } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { queryRicetta, queryRicette, useRicette } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { ImportaCsv } from './ImportaCsv.js';
import { PannelloAllergeni } from './Allergeni.js';
import { PannelloNutrizione } from './Nutrizione.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';

/** Errori propri delle ricette con un messaggio specifico; gli altri come nel resto dell'app. */
function ErroreRicetta({ errore, nomi }: { errore: unknown; nomi: Map<string, string> }) {
  const { t } = useTranslation('ricette');
  if (errore instanceof ErroreApi) {
    const d = (errore.dettagli ?? {}) as { percorso?: string[]; ricette?: { nome: string }[] };
    const testo =
      errore.codice === 'CICLO_RICETTA'
        ? t('errori.ciclo', {
            percorso: (d.percorso ?? []).map((id) => nomi.get(id) ?? '?').join(' → '),
          })
        : errore.codice === 'TROPPO_ANNIDATA'
          ? t('errori.troppoAnnidata', { n: LIVELLI_MAX_RICETTA })
          : errore.codice === 'RICETTA_IN_USO'
            ? t('errori.inUso', { elenco: (d.ricette ?? []).map((r) => r.nome).join(', ') })
            : errore.codice === 'INGREDIENTE_NON_VALIDO'
              ? t('errori.ingredienteNonValido')
              : errore.codice === 'NOME_DUPLICATO'
                ? t('errori.nomeDuplicato')
                : null;
    if (testo)
      return (
        <p role="alert" className="rounded-md bg-stato-critico-sfondo px-3 py-2 text-stato-critico">
          {testo}
        </p>
      );
  }
  return <AvvisoErrore errore={errore} />;
}

/** Testo numerico del campo → numero (accetta la virgola), `null` se vuoto, `NaN` se errato. */
function numero(testo: string): number | null {
  const s = testo.trim().replace(',', '.');
  return s === '' ? null : Number(s);
}
const testoDi = (n: number | null) => (n === null ? '' : String(n));

interface Riga {
  /** `m:<id>` materia prima, `r:<id>` semilavorato, `''` da scegliere. */
  scelta: string;
  quantita: string;
  unita: UnitaIngrediente;
}

function ModuloRicetta({
  tenantId,
  dettaglio,
  ricette,
  materie,
  nomi,
  onChiudi,
}: {
  tenantId: string;
  dettaglio: DettaglioRicetta;
  ricette: readonly Ricetta[];
  materie: readonly MateriaPrima[];
  nomi: Map<string, string>;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('ricette');
  const op = useRicette(tenantId);
  const [resa, setResa] = useState(testoDi(dettaglio.resaPercentuale));
  const [peso, setPeso] = useState(testoDi(dettaglio.pesoPorzioneG));
  const [porzioni, setPorzioni] = useState(testoDi(dettaglio.porzioniPerRicetta));
  const [righe, setRighe] = useState<Riga[]>(() =>
    dettaglio.composizione.map((c) => ({
      scelta: c.materiaPrimaId ? `m:${c.materiaPrimaId}` : `r:${c.sottoRicettaId ?? ''}`,
      quantita: String(c.quantita),
      unita: c.unita,
    })),
  );
  const [incompleta, setIncompleta] = useState(false);
  const semilavorati = ricette.filter(
    (r) =>
      r.id !== dettaglio.id &&
      (r.tipo === 'semilavorato' || righe.some((x) => x.scelta === `r:${r.id}`)),
  );
  const cambia = (i: number, campo: Partial<Riga>) => {
    setRighe((l) => l.map((x, j) => (j === i ? { ...x, ...campo } : x)));
  };
  const errore = op.modifica.error ?? op.componi.error;
  const inCorso = op.modifica.isPending || op.componi.isPending;

  function invia(e: FormEvent) {
    e.preventDefault();
    const composizione: RigaComposizione[] = [];
    for (const r of righe) {
      const q = numero(r.quantita);
      if (!r.scelta || q === null || !(q > 0)) {
        setIncompleta(true);
        return;
      }
      const id = r.scelta.slice(2);
      composizione.push(
        r.scelta.startsWith('m:')
          ? { materiaPrimaId: id, quantita: q, unita: r.unita }
          : { sottoRicettaId: id, quantita: q, unita: r.unita },
      );
    }
    setIncompleta(false);
    const porz = numero(porzioni);
    op.modifica.mutate(
      {
        id: dettaglio.id,
        resaPercentuale: numero(resa),
        pesoPorzioneG: numero(peso),
        porzioniPerRicetta: porz === null ? null : Math.round(porz),
      },
      {
        onSuccess: () => {
          op.componi.mutate({ id: dettaglio.id, righe: composizione });
        },
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-4 border-t border-neutro-200 pt-4"
      aria-label={t('apriDi', { nome: dettaglio.nome })}
    >
      {dettaglio.usataIn.length > 0 ? (
        <p className="text-sm text-neutro-700">
          {t('usataIn', { elenco: dettaglio.usataIn.map((u) => u.nome).join(', ') })}
        </p>
      ) : null}
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('dati')}</legend>
        <Campo
          etichetta={t('resa')}
          aiuto={t('aiutoResa')}
          inputMode="decimal"
          value={resa}
          onChange={(e) => {
            setResa(e.target.value);
          }}
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Campo
            etichetta={t('pesoPorzione')}
            inputMode="decimal"
            value={peso}
            onChange={(e) => {
              setPeso(e.target.value);
            }}
          />
          <Campo
            etichetta={t('porzioni')}
            inputMode="numeric"
            value={porzioni}
            onChange={(e) => {
              setPorzioni(e.target.value);
            }}
          />
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('composizione')}</legend>
        {righe.length === 0 ? (
          <p className="text-sm text-neutro-700">{t('nessunIngrediente')}</p>
        ) : null}
        {righe.map((r, i) => {
          const n = i + 1;
          return (
            <div key={i} className="flex flex-col gap-2 rounded-md bg-neutro-50 p-3">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium">{t('ingrediente', { n })}</span>
                <select
                  className={classeSelect}
                  value={r.scelta}
                  onChange={(e) => {
                    cambia(i, { scelta: e.target.value });
                  }}
                >
                  <option value="">{t('scegli')}</option>
                  <optgroup label={t('materiePrime')}>
                    {materie.map((m) => (
                      <option key={m.id} value={`m:${m.id}`}>
                        {m.nome}
                      </option>
                    ))}
                  </optgroup>
                  {semilavorati.length > 0 ? (
                    <optgroup label={t('semilavorati')}>
                      {semilavorati.map((s) => (
                        <option key={s.id} value={`r:${s.id}`}>
                          {s.nome}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
              </label>
              <div className="flex items-end gap-2">
                <Campo
                  className="flex-1"
                  etichetta={t('quantita', { n })}
                  inputMode="decimal"
                  value={r.quantita}
                  onChange={(e) => {
                    cambia(i, { quantita: e.target.value });
                  }}
                />
                <label className="flex w-24 flex-col gap-1">
                  <span className="font-medium">{t('unita', { n })}</span>
                  <select
                    className={classeSelect}
                    value={r.unita}
                    onChange={(e) => {
                      cambia(i, { unita: e.target.value as UnitaIngrediente });
                    }}
                  >
                    {UNITA_INGREDIENTE.map((u) => (
                      <option key={u} value={u}>
                        {t(`unitaNomi.${u}`)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                className="min-h-tocco self-start underline"
                onClick={() => {
                  setRighe((l) => l.filter((_, j) => j !== i));
                }}
              >
                {t('togli', { n })}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="min-h-tocco self-start rounded-md border border-bordo-controllo bg-superficie px-3"
          onClick={() => {
            setRighe((l) => [...l, { scelta: '', quantita: '', unita: 'g' }]);
          }}
        >
          {t('aggiungiRiga')}
        </button>
      </fieldset>
      <PannelloAllergeni tenantId={tenantId} id={dettaglio.id} />
      <PannelloNutrizione tenantId={tenantId} id={dettaglio.id} />
      {dettaglio.tipo === 'prodotto' ? (
        <Link
          to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta"
          params={{ tenantId, ricettaId: dettaglio.id }}
          className="min-h-tocco self-start underline"
        >
          {t('etichetta')}
        </Link>
      ) : null}
      {dettaglio.tipo === 'prodotto' ? (
        <Link
          to="/t/$tenantId/impostazioni/ricette/$ricettaId/scheda"
          params={{ tenantId, ricettaId: dettaglio.id }}
          className="min-h-tocco self-start underline"
        >
          {t('schedaProdotto')}
        </Link>
      ) : null}
      <Link
        to="/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta-interna"
        params={{ tenantId, ricettaId: dettaglio.id }}
        className="min-h-tocco self-start underline"
      >
        {t('etichettaInterna')}
      </Link>
      {incompleta ? (
        <p role="alert" className="text-stato-critico">
          {t('rigaIncompleta')}
        </p>
      ) : null}
      {errore ? <ErroreRicetta errore={errore} nomi={nomi} /> : null}
      {op.componi.isSuccess && !inCorso ? <AvvisoOk>{t('salvata')}</AvvisoOk> : null}
      <InviaModulo inCorso={inCorso} testo={t('salva')} testoInCorso={t('salvataggio')} />
      <button type="button" className="min-h-tocco underline" onClick={onChiudi}>
        {t('chiudi')}
      </button>
    </form>
  );
}

function EditorRicetta(props: {
  tenantId: string;
  id: string;
  ricette: readonly Ricetta[];
  materie: readonly MateriaPrima[];
  nomi: Map<string, string>;
  onChiudi: () => void;
}) {
  const dettaglio = useQuery(queryRicetta(props.tenantId, props.id));
  if (dettaglio.error) return <AvvisoErrore errore={dettaglio.error} />;
  if (!dettaglio.data) return null;
  return <ModuloRicetta key={dettaglio.data.id} dettaglio={dettaglio.data} {...props} />;
}

/** F-142/F-300: ricette e prodotti con composizione, semilavorati, resa e porzioni. */
export function PaginaRicette() {
  const { t } = useTranslation('ricette');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const ricette = useQuery(queryRicette(tenantId, true));
  const materie = useQuery(queryMateriePrime(tenantId));
  const op = useRicette(tenantId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<TipoRicetta>('prodotto');
  const [aperta, setAperta] = useState<string | null>(null);
  const elenco = ricette.data?.ricette ?? [];
  const nomi = new Map(elenco.map((r) => [r.id, r.nome]));
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    op.crea.mutate(
      { nome: nome.trim(), tipo },
      {
        onSuccess: (r) => {
          setNome('');
          setAperta(r.id);
        },
      },
    );
  }
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <ImportaCsv tenantId={tenantId} oggetto="ricette" scrive={scrive} />
      {(contesto.data?.permessi.export.livello ?? 'nessuno') !== 'nessuno' ? (
        <ScaricaPdf
          tenantId={tenantId}
          richiesta={{ tipo: 'scheda_prodotto' }}
          etichetta={t('schedeTuttePdf')}
        />
      ) : null}
      {scrive ? (
        <form
          noValidate
          onSubmit={invia}
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4"
          aria-labelledby="titolo-nuova-ricetta"
        >
          <h2 id="titolo-nuova-ricetta" className="text-lg font-semibold">
            {t('nuova')}
          </h2>
          <Campo
            etichetta={t('nome')}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('tipo')}</span>
            <select
              className={classeSelect}
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value as TipoRicetta);
              }}
            >
              {TIPI_RICETTA.map((x) => (
                <option key={x} value={x}>
                  {t(`tipi.${x}`)}
                </option>
              ))}
            </select>
          </label>
          {op.crea.error ? <ErroreRicetta errore={op.crea.error} nomi={nomi} /> : null}
          <InviaModulo
            inCorso={op.crea.isPending}
            testo={t('crea')}
            testoInCorso={t('salvataggio')}
          />
        </form>
      ) : null}
      {ricette.error ? <AvvisoErrore errore={ricette.error} /> : null}
      {op.modifica.error && !aperta ? (
        <ErroreRicetta errore={op.modifica.error} nomi={nomi} />
      ) : null}
      {ricette.data && elenco.length === 0 ? <p>{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-lg bg-superficie p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="font-medium">{r.nome}</span>
                <span className="text-sm text-neutro-700">
                  {[t(`tipi.${r.tipo}`), r.attiva ? null : t('disattivata')]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              {scrive ? (
                <span className="flex gap-4">
                  {aperta === r.id ? null : (
                    <button
                      type="button"
                      className="min-h-tocco underline"
                      aria-label={t('apriDi', { nome: r.nome })}
                      onClick={() => {
                        setAperta(r.id);
                      }}
                    >
                      {t('apri')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="min-h-tocco underline"
                    aria-label={t(r.attiva ? 'disattivaDi' : 'riattivaDi', { nome: r.nome })}
                    onClick={() => {
                      op.modifica.mutate({ id: r.id, attiva: !r.attiva });
                    }}
                  >
                    {r.attiva ? t('disattiva') : t('riattiva')}
                  </button>
                </span>
              ) : null}
            </div>
            {scrive && aperta === r.id ? (
              <EditorRicetta
                tenantId={tenantId}
                id={r.id}
                ricette={elenco.filter((x) => x.attiva)}
                materie={materie.data?.materie ?? []}
                nomi={nomi}
                onChiudi={() => {
                  setAperta(null);
                }}
              />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
