import {
  ALLERGENI_UE,
  BASI_DATO_NUTRIZIONALE,
  NUTRIENTI_UE,
  RIFERIMENTI_NUTRIENTI,
  UNITA_COSTO,
  type BaseDatoNutrizionale,
  type CodiceAllergene,
  type CodiceNutriente,
  fonteNutrientiCiqual,
  nutrientiDaBancaDati,
  type AlimentoBancaDati,
  type DatiSchedaMateria,
  type Nutrienti,
  type RiferimentoNutrienti,
  type SchedaMateria,
  type UnitaCosto,
} from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { querySchedeMaterie, useSchedeMaterie } from '../../api/materie-prime.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';
import { ImportaCsv } from '../ricette/ImportaCsv.js';
import { CercaBancaDati } from './CercaBancaDati.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/schede-materie');
const classeSelect =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';

type Presenza = 'assente' | 'contiene' | 'tracce';
const nomeAllergene = new Map(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/** Testo numerico → numero (accetta la virgola), `null` se vuoto, `NaN` se errato. */
function numero(testo: string): number | null {
  const s = testo.trim().replace(',', '.');
  return s === '' ? null : Number(s);
}
const testoDi = (n: number | null | undefined) =>
  n === null || n === undefined ? '' : String(n).replace('.', ',');
const valido = (n: number | null) => n === null || (Number.isFinite(n) && n >= 0);

function ErroreScheda({ errore }: { errore: unknown }) {
  const { t } = useTranslation('schedeMaterie');
  if (errore instanceof ErroreApi) {
    const testo =
      errore.codice === 'TRACCIA_GIA_ALLERGENE'
        ? t('errori.tracciaGiaAllergene')
        : errore.codice === 'COSTO_INCOMPLETO'
          ? t('errori.costoIncompleto')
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

/** Riepilogo della scheda: allergeni, tracce e dati mancanti. */
function Riepilogo({ s }: { s: SchedaMateria }) {
  const { t } = useTranslation('schedeMaterie');
  const nomi = (c: readonly CodiceAllergene[]) => c.map((x) => nomeAllergene.get(x)).join(', ');
  return (
    <span className="flex flex-col text-sm text-neutro-700">
      {s.allergeni && s.allergeni.length > 0 ? (
        <span>{t('allergeniDi', { elenco: nomi(s.allergeni) })}</span>
      ) : s.allergeni ? (
        <span>{t('nessunAllergene')}</span>
      ) : null}
      {s.tracce && s.tracce.length > 0 ? (
        <span>{t('tracceDi', { elenco: nomi(s.tracce) })}</span>
      ) : null}
      {s.mancanze.length > 0 ? (
        <span className="font-medium text-stato-attenzione">
          {t('mancano', { elenco: s.mancanze.map((m) => t(`mancanze.${m}`)).join(', ') })}
        </span>
      ) : null}
    </span>
  );
}

function ModuloScheda({
  tenantId,
  scheda,
  onChiudi,
}: {
  tenantId: string;
  scheda: SchedaMateria;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('schedeMaterie');
  const op = useSchedeMaterie(tenantId);
  const [verificati, setVerificati] = useState(scheda.allergeni !== null);
  const [presenze, setPresenze] = useState<Record<CodiceAllergene, Presenza>>(
    () =>
      Object.fromEntries(
        ALLERGENI_UE.map((a) => [
          a.codice,
          scheda.allergeni?.includes(a.codice)
            ? 'contiene'
            : scheda.tracce?.includes(a.codice)
              ? 'tracce'
              : 'assente',
        ]),
      ) as Record<CodiceAllergene, Presenza>,
  );
  const [fonteAllergeni, setFonteAllergeni] = useState(scheda.fonteAllergeni ?? '');
  const [riferimento, setRiferimento] = useState<RiferimentoNutrienti>(scheda.riferimentoNutrienti);
  const [valori, setValori] = useState<Record<string, string>>(() =>
    Object.fromEntries(NUTRIENTI_UE.map((n) => [n.codice, testoDi(scheda.nutrienti[n.codice])])),
  );
  const [base, setBase] = useState<BaseDatoNutrizionale | ''>(scheda.baseNutrienti ?? '');
  const [fonteNutrienti, setFonteNutrienti] = useState(scheda.fonteNutrienti ?? '');
  const [costo, setCosto] = useState(testoDi(scheda.costoAcquisto));
  const [costoUnita, setCostoUnita] = useState<UnitaCosto | ''>(scheda.costoUnita ?? '');
  const [costoData, setCostoData] = useState(scheda.costoAggiornatoIl ?? '');
  const [peso, setPeso] = useState(testoDi(scheda.pesoUnitarioG));
  const [densita, setDensita] = useState(testoDi(scheda.densitaGMl));
  const [numeriErrati, setNumeriErrati] = useState(false);

  // F-313: valori proposti dalla banca dati, da controllare e salvare.
  function usaBancaDati(a: AlimentoBancaDati) {
    const { nutrienti } = nutrientiDaBancaDati(a);
    setValori(
      Object.fromEntries(NUTRIENTI_UE.map((n) => [n.codice, testoDi(nutrienti[n.codice])])),
    );
    setRiferimento('100g');
    setBase('dati_generali');
    setFonteNutrienti(fonteNutrientiCiqual(a.codice));
  }

  function invia(e: FormEvent) {
    e.preventDefault();
    const nutrienti: Nutrienti = {};
    const numeri: (number | null)[] = [];
    for (const n of NUTRIENTI_UE) {
      const v = numero(valori[n.codice] ?? '');
      numeri.push(v);
      if (v !== null) nutrienti[n.codice as CodiceNutriente] = v;
    }
    const c = numero(costo);
    const p = numero(peso);
    const d = numero(densita);
    if (![...numeri, c, p, d].every(valido) || p === 0 || d === 0) {
      setNumeriErrati(true);
      return;
    }
    setNumeriErrati(false);
    const codici = (x: Presenza) =>
      ALLERGENI_UE.filter((a) => presenze[a.codice] === x).map((a) => a.codice);
    const dati: DatiSchedaMateria = {
      allergeni: verificati ? codici('contiene') : null,
      tracce: verificati ? codici('tracce') : null,
      fonteAllergeni: fonteAllergeni.trim() || null,
      nutrienti,
      riferimentoNutrienti: riferimento,
      baseNutrienti: base || null,
      fonteNutrienti: fonteNutrienti.trim() || null,
      costoAcquisto: c,
      costoUnita: costoUnita || null,
      costoAggiornatoIl: costoData || null,
      pesoUnitarioG: p,
      densitaGMl: d,
    };
    op.salva.mutate({ id: scheda.materiaPrimaId, ...dati });
  }

  const salvata = op.salva.data;
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-5 border-t border-neutro-200 pt-4"
      aria-label={t('apriDi', { nome: scheda.nome })}
    >
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('sezioneAllergeni')}</legend>
        <label className="flex min-h-tocco items-center gap-2">
          <input
            type="checkbox"
            className="size-5"
            checked={verificati}
            onChange={(e) => {
              setVerificati(e.target.checked);
            }}
          />
          <span>{t('allergeniVerificati')}</span>
        </label>
        <p className="text-sm text-neutro-700">{t('aiutoAllergeni')}</p>
        {verificati ? (
          <ul className="flex flex-col gap-2">
            {ALLERGENI_UE.map((a) => (
              <li key={a.codice} className="flex flex-col gap-1 rounded-md bg-neutro-50 p-3">
                <label className="flex flex-col gap-1">
                  <span className="font-medium">{a.nome}</span>
                  <select
                    className={classeSelect}
                    value={presenze[a.codice]}
                    onChange={(e) => {
                      const v = e.target.value as Presenza;
                      setPresenze((x) => ({ ...x, [a.codice]: v }));
                    }}
                  >
                    {(['assente', 'contiene', 'tracce'] as const).map((p) => (
                      <option key={p} value={p}>
                        {t(`presenza.${p}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <details className="text-sm text-neutro-700">
                  <summary className="cursor-pointer">{t('testoPunto')}</summary>
                  <p>{a.testo}</p>
                </details>
              </li>
            ))}
          </ul>
        ) : null}
        <Campo
          etichetta={t('fonteAllergeni')}
          value={fonteAllergeni}
          maxLength={200}
          onChange={(e) => {
            setFonteAllergeni(e.target.value);
          }}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('sezioneNutrienti')}</legend>
        <p className="text-sm text-neutro-700">{t('obbligatori')}</p>
        <CercaBancaDati tenantId={tenantId} onScegli={usaBancaDati} />
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('riferimento')}</span>
          <select
            className={classeSelect}
            value={riferimento}
            onChange={(e) => {
              setRiferimento(e.target.value as RiferimentoNutrienti);
            }}
          >
            {RIFERIMENTI_NUTRIENTI.map((r) => (
              <option key={r} value={r}>
                {t(`riferimenti.${r}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {NUTRIENTI_UE.map((n) => (
            <Campo
              key={n.codice}
              className={n.diCui ? 'sm:pl-4' : undefined}
              etichetta={t(n.diCui ? 'diCui' : 'nutriente', {
                nome: n.diCui ? n.nome.toLowerCase() : n.nome,
                unita: n.unita,
              })}
              inputMode="decimal"
              value={valori[n.codice] ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                setValori((x) => ({ ...x, [n.codice]: v }));
              }}
            />
          ))}
        </div>
        <label className="flex flex-col gap-1">
          <span className="font-medium">{t('baseNutrienti')}</span>
          <select
            className={classeSelect}
            value={base}
            onChange={(e) => {
              setBase(e.target.value as BaseDatoNutrizionale | '');
            }}
          >
            <option value="">{t('basi.nessuna')}</option>
            {BASI_DATO_NUTRIZIONALE.map((b) => (
              <option key={b} value={b}>
                {t(`basi.${b}`)}
              </option>
            ))}
          </select>
        </label>
        <Campo
          etichetta={t('fonteNutrienti')}
          value={fonteNutrienti}
          maxLength={200}
          onChange={(e) => {
            setFonteNutrienti(e.target.value);
          }}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('sezioneCosto')}</legend>
        <div className="grid grid-cols-2 gap-3">
          <Campo
            etichetta={t('costo')}
            inputMode="decimal"
            value={costo}
            onChange={(e) => {
              setCosto(e.target.value);
            }}
          />
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('costoUnita')}</span>
            <select
              className={classeSelect}
              value={costoUnita}
              onChange={(e) => {
                setCostoUnita(e.target.value as UnitaCosto | '');
              }}
            >
              <option value="">{t('scegliUnita')}</option>
              {UNITA_COSTO.map((u) => (
                <option key={u} value={u}>
                  {t(`unitaCosto.${u}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Campo
          etichetta={t('costoData')}
          type="date"
          value={costoData}
          onChange={(e) => {
            setCostoData(e.target.value);
          }}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-medium">{t('sezioneConversioni')}</legend>
        <p className="text-sm text-neutro-700">{t('aiutoConversioni')}</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo
            etichetta={t('pesoUnitario')}
            inputMode="decimal"
            value={peso}
            onChange={(e) => {
              setPeso(e.target.value);
            }}
          />
          <Campo
            etichetta={t('densita')}
            inputMode="decimal"
            value={densita}
            onChange={(e) => {
              setDensita(e.target.value);
            }}
          />
        </div>
      </fieldset>

      <p className="text-sm text-neutro-700">{t('nota')}</p>
      {numeriErrati ? (
        <p role="alert" className="text-stato-critico">
          {t('numeroNonValido')}
        </p>
      ) : null}
      {op.salva.error ? <ErroreScheda errore={op.salva.error} /> : null}
      {salvata && !op.salva.isPending ? (
        <AvvisoOk>
          {t('salvata')}
          {salvata.nutrientiMancanti.length > 0
            ? ` ${t('nutrientiMancanti', {
                elenco: salvata.nutrientiMancanti
                  .map((c) => {
                    const n = NUTRIENTI_UE.find((x) => x.codice === c);
                    return n ? `${n.nome} (${n.unita})` : c;
                  })
                  .join(', '),
              })}`
            : ''}
        </AvvisoOk>
      ) : null}
      <InviaModulo
        inCorso={op.salva.isPending}
        testo={t('salva')}
        testoInCorso={t('salvataggio')}
      />
      <button type="button" className="min-h-tocco underline" onClick={onChiudi}>
        {t('chiudi')}
      </button>
    </form>
  );
}

/** F-301: allergeni, tracce, valori nutrizionali e costo delle materie prime. */
export function PaginaSchedeMaterie() {
  const { t } = useTranslation('schedeMaterie');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const schede = useQuery(querySchedeMaterie(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );
  const [soloMancanti, setSoloMancanti] = useState(false);
  const [aperta, setAperta] = useState<string | null>(null);
  const tutte = schede.data?.schede ?? [];
  const elenco = soloMancanti ? tutte.filter((s) => s.mancanze.length > 0) : tutte;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <ImportaCsv tenantId={tenantId} oggetto="materie" scrive={scrive} />
      <label className="flex min-h-tocco items-center gap-2">
        <input
          type="checkbox"
          className="size-5"
          checked={soloMancanti}
          onChange={(e) => {
            setSoloMancanti(e.target.checked);
          }}
        />
        <span>{t('soloMancanti')}</span>
      </label>
      {schede.error ? <AvvisoErrore errore={schede.error} /> : null}
      {schede.data && elenco.length === 0 ? (
        <p>{soloMancanti && tutte.length > 0 ? t('nessunaMancante') : t('nessuna')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {elenco.map((s) => (
          <li key={s.materiaPrimaId} className="flex flex-col gap-3 rounded-lg bg-superficie p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="font-medium">{s.nome}</span>
                <Riepilogo s={s} />
              </span>
              {scrive && aperta !== s.materiaPrimaId ? (
                <button
                  type="button"
                  className="min-h-tocco underline"
                  aria-label={t('apriDi', { nome: s.nome })}
                  onClick={() => {
                    setAperta(s.materiaPrimaId);
                  }}
                >
                  {t('apri')}
                </button>
              ) : null}
            </div>
            {scrive && aperta === s.materiaPrimaId ? (
              <ModuloScheda
                key={s.materiaPrimaId}
                tenantId={tenantId}
                scheda={s}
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
