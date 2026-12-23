import {
  numeroOppureNull,
  ALLERGENI_UE,
  BASI_DATO_NUTRIZIONALE,
  fonteConValoriModificati,
  fonteNutrientiBancaDati,
  NUTRIENTI_UE,
  nutrientiDaBancaDati,
  RIFERIMENTI_NUTRIENTI,
  UNITA_COSTO,
  type AlimentoBancaDati,
  type BaseDatoNutrizionale,
  type CodiceAllergene,
  type CodiceNutriente,
  type DatiSchedaMateria,
  type Nutrienti,
  type RiferimentoNutrienti,
  type SchedaMateria,
  type UnitaCosto,
} from '@haccp/shared';
import { Avviso, Selezione } from '@haccp/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { useSchedeMaterie } from '../../api/materie-prime.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import { CercaBancaDati } from './CercaBancaDati.js';

type Presenza = 'assente' | 'contiene' | 'tracce';

/** F-408: lettore unico dei numeri («1.000» = 1000, «1e3» non valido). Testo numerico → numero (accetta la virgola), `null` se vuoto, `NaN` se errato. */
function numero(testo: string): number | null {
  return numeroOppureNull(testo);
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
        <Avviso tono="critico" role="alert">
          <p>{testo}</p>
        </Avviso>
      );
  }
  return <AvvisoErrore errore={errore} />;
}

/** Una parte del modulo con il suo titolo. */
function Sezione({ titolo, children }: { titolo: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 text-titolo-scheda">{titolo}</legend>
      {children}
    </fieldset>
  );
}

/**
 * F-301/F-270: la scheda di una materia prima nel pannello largo. A sinistra gli allergeni, a
 * destra nutrienti, costo e conversioni: si copiano insieme dalla scheda tecnica del fornitore.
 */
export function ModuloScheda({
  tenantId,
  scheda,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  scheda: SchedaMateria;
  onChiudi: () => void;
  onSalvata: (s: SchedaMateria) => void;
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
    setRiferimento(a.riferimento);
    setBase('dati_generali');
    setFonteNutrienti(fonteNutrientiBancaDati(a));
  }

  function invia() {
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
    op.salva.mutate({ id: scheda.materiaPrimaId, ...dati }, { onSuccess: onSalvata });
  }
  /** Dopo un invio con numeri errati il campo lo mostra (e riceve il focus). */
  const errato = (testo: string, positivo = false) =>
    numeriErrati && (!valido(numero(testo)) || (positivo && numero(testo) === 0))
      ? [t('numeroErrato')]
      : undefined;

  return (
    <PannelloModulo
      titolo={t('apriDi', { nome: scheda.nome })}
      descrizione={t('nota')}
      larghezza="larga"
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('salva')}
      azioneInCorso={t('salvataggio')}
      inCorso={op.salva.isPending}
      avviso={
        numeriErrati ? (
          <p role="alert" className="text-sm font-medium text-tono-critico">
            {t('numeroNonValido')}
          </p>
        ) : op.salva.error ? (
          <ErroreScheda errore={op.salva.error} />
        ) : null
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Sezione titolo={t('sezioneAllergeni')}>
          <label className="flex min-h-tocco items-center gap-2.5 md:min-h-controllo md:text-sm">
            <input
              type="checkbox"
              checked={verificati}
              onChange={(e) => {
                setVerificati(e.target.checked);
              }}
            />
            <span>{t('allergeniVerificati')}</span>
          </label>
          {verificati ? (
            <>
              <ul className="flex flex-col divide-y divide-primario/10">
                {ALLERGENI_UE.map((a) => (
                  <li key={a.codice}>
                    <label className="grid grid-cols-[minmax(0,1fr)_11rem] items-center gap-3 py-1 md:text-sm">
                      <span>{a.nome}</span>
                      <Selezione
                        value={presenze[a.codice]}
                        className={presenze[a.codice] === 'assente' ? undefined : 'font-semibold'}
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
                      </Selezione>
                    </label>
                  </li>
                ))}
              </ul>
              <details className="text-sm text-neutro-700">
                <summary className="flex min-h-tocco cursor-pointer items-center font-medium text-accento md:min-h-controllo">
                  {t('testoPunto')}
                </summary>
                <dl className="flex flex-col gap-2">
                  {ALLERGENI_UE.map((a) => (
                    <div key={a.codice}>
                      <dt className="font-medium">{a.nome}</dt>
                      <dd>{a.testo}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </>
          ) : (
            <p className="text-sm text-neutro-600">{t('aiutoAllergeni')}</p>
          )}
          <Campo
            etichetta={t('fonteAllergeni')}
            value={fonteAllergeni}
            maxLength={200}
            onChange={(e) => {
              setFonteAllergeni(e.target.value);
            }}
          />
        </Sezione>

        <div className="flex min-w-0 flex-col gap-6">
          <Sezione titolo={t('sezioneNutrienti')}>
            <CercaBancaDati tenantId={tenantId} onScegli={usaBancaDati} />
            <p className="text-sm text-neutro-600">{t('obbligatori')}</p>
            <label className="flex flex-col gap-1">
              <span className="font-medium md:text-sm">{t('riferimento')}</span>
              <Selezione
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
              </Selezione>
            </label>
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              {NUTRIENTI_UE.map((n) => (
                <Campo
                  key={n.codice}
                  etichetta={t(n.diCui ? 'diCui' : 'nutriente', {
                    nome: n.diCui ? n.nome.toLowerCase() : n.nome,
                    unita: n.unita,
                  })}
                  inputMode="decimal"
                  value={valori[n.codice] ?? ''}
                  errori={errato(valori[n.codice] ?? '')}
                  onChange={(e) => {
                    const v = e.target.value;
                    setValori((x) => ({ ...x, [n.codice]: v }));
                    // F-296: un valore ripreso dalla banca dati e poi cambiato resta segnato.
                    setFonteNutrienti(fonteConValoriModificati);
                  }}
                />
              ))}
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-medium md:text-sm">{t('baseNutrienti')}</span>
              <Selezione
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
              </Selezione>
            </label>
            <Campo
              etichetta={t('fonteNutrienti')}
              value={fonteNutrienti}
              maxLength={200}
              onChange={(e) => {
                setFonteNutrienti(e.target.value);
              }}
            />
          </Sezione>

          <Sezione titolo={t('sezioneCosto')}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Campo
                etichetta={t('costo')}
                inputMode="decimal"
                value={costo}
                errori={errato(costo)}
                onChange={(e) => {
                  setCosto(e.target.value);
                }}
              />
              <label className="flex flex-col gap-1">
                <span className="font-medium md:text-sm">{t('costoUnita')}</span>
                <Selezione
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
                </Selezione>
              </label>
              <Campo
                className="col-span-2 sm:col-span-1"
                etichetta={t('costoData')}
                type="date"
                value={costoData}
                onChange={(e) => {
                  setCostoData(e.target.value);
                }}
              />
            </div>
          </Sezione>

          <Sezione titolo={t('sezioneConversioni')}>
            <p className="text-sm text-neutro-600">{t('aiutoConversioni')}</p>
            <div className="grid grid-cols-2 gap-3">
              <Campo
                etichetta={t('pesoUnitario')}
                inputMode="decimal"
                value={peso}
                errori={errato(peso, true)}
                onChange={(e) => {
                  setPeso(e.target.value);
                }}
              />
              <Campo
                etichetta={t('densita')}
                inputMode="decimal"
                value={densita}
                errori={errato(densita, true)}
                onChange={(e) => {
                  setDensita(e.target.value);
                }}
              />
            </div>
          </Sezione>
        </div>
      </div>
    </PannelloModulo>
  );
}
