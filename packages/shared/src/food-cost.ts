/**
 * F-207 (corsia A): food cost. Costo delle materie prime di una ricetta (F-300) dai costi
 * d'acquisto (ultimo arrivo, F-207, oppure scheda della materia prima, F-301), con i semilavorati
 * annidati; costo al kg e all'unità di vendita con manodopera, energia, spese generali, imballo ed
 * etichetta; margine reale, food cost % e prezzo consigliato dal margine obiettivo. Funzioni pure
 * con `decimal.js`. Nessun valore predefinito: parametri e prezzi li inserisce l'azienda; quelli
 * mancanti valgono zero e sono elencati.
 */
import Decimal from 'decimal.js';
import { z } from 'zod';

export const UNITA_COSTO_LOTTO = ['kg', 'l', 'pz'] as const;
export type UnitaCostoLotto = (typeof UNITA_COSTO_LOTTO)[number];

export interface CostoMateria {
  nome: string;
  /** Euro per `unita`; `null` se nessun costo è noto. */
  costo: { importo: number; unita: UnitaCostoLotto; fonte: 'arrivo' | 'scheda' } | null;
  pesoUnitarioG: number | null;
  densitaGMl: number | null;
}

export interface RigaRicettaCosto {
  materiaPrimaId: string | null;
  sottoRicettaId: string | null;
  quantita: number;
  unita: string;
}

export interface RicettaCosto {
  nome: string;
  composizione: readonly RigaRicettaCosto[];
  resaPercentuale: number | null;
  pesoPorzioneG: number | null;
}

export interface DatiCosto {
  ricette: ReadonlyMap<string, RicettaCosto>;
  materie: ReadonlyMap<string, CostoMateria>;
}

export interface CostoRicetta {
  /** Euro al kg di prodotto finito (dopo la resa); `null` se il peso non è calcolabile. */
  costoKg: Decimal | null;
  /** Cosa manca per un calcolo completo (nomi di materie o semilavorati). */
  mancanze: string[];
}

const MASSA: Record<string, number> = { g: 1, kg: 1000 };
const VOLUME: Record<string, number> = { ml: 1, l: 1000 };

/** Grammi di una quantità di materia prima (volume con la densità, pezzi con il peso unitario). */
function grammi(q: number, unita: string, m: CostoMateria): Decimal | null {
  const d = new Decimal(q);
  if (MASSA[unita]) return d.times(MASSA[unita]);
  if (VOLUME[unita])
    return m.densitaGMl === null ? null : d.times(VOLUME[unita]).times(m.densitaGMl);
  if (unita === 'pz') return m.pesoUnitarioG === null ? null : d.times(m.pesoUnitarioG);
  return null;
}

/** Quantità di materia prima espressa nell'unità del suo costo (kg, l o pz). */
export function quantitaNellUnitaDelCosto(
  q: number,
  unita: string,
  verso: UnitaCostoLotto,
  m: Pick<CostoMateria, 'pesoUnitarioG' | 'densitaGMl'> & { nome?: string },
): Decimal | null {
  const d = new Decimal(q);
  const mm = { nome: '', costo: null, ...m };
  if (verso === 'kg' && MASSA[unita]) return d.times(MASSA[unita]).dividedBy(1000);
  if (verso === 'l' && VOLUME[unita]) return d.times(VOLUME[unita]).dividedBy(1000);
  if (verso === 'pz' && unita === 'pz') return d;
  const g = grammi(q, unita, mm);
  if (!g) return null;
  if (verso === 'kg') return g.dividedBy(1000);
  if (verso === 'l')
    return m.densitaGMl === null ? null : g.dividedBy(m.densitaGMl).dividedBy(1000);
  return m.pesoUnitarioG === null ? null : g.dividedBy(m.pesoUnitarioG);
}

/**
 * Costo al kg di una ricetta: somma dei costi delle righe diviso il peso della dose dopo la resa
 * (resa non indicata = 100). I semilavorati entrano con il loro costo al kg (righe in g o kg).
 */
export function costoRicetta(
  id: string,
  dati: DatiCosto,
  memo = new Map<string, CostoRicetta>(),
  inCorso = new Set<string>(),
): CostoRicetta {
  const salvato = memo.get(id);
  if (salvato) return salvato;
  const r = dati.ricette.get(id);
  if (!r || inCorso.has(id) || r.composizione.length === 0) {
    const vuoto = { costoKg: null, mancanze: [r?.nome ?? id] };
    memo.set(id, vuoto);
    return vuoto;
  }
  inCorso.add(id);
  let costo = new Decimal(0);
  let pesoG = new Decimal(0);
  let pesoNoto = true;
  const mancanze = new Set<string>();
  for (const c of r.composizione) {
    if (c.materiaPrimaId) {
      const m = dati.materie.get(c.materiaPrimaId);
      if (!m) {
        mancanze.add(c.materiaPrimaId);
        pesoNoto = false;
        continue;
      }
      const g = grammi(c.quantita, c.unita, m);
      if (g) pesoG = pesoG.plus(g);
      else {
        pesoNoto = false;
        mancanze.add(m.nome);
      }
      const q = m.costo ? quantitaNellUnitaDelCosto(c.quantita, c.unita, m.costo.unita, m) : null;
      if (m.costo && q) costo = costo.plus(q.times(m.costo.importo));
      else mancanze.add(m.nome);
    } else if (c.sottoRicettaId) {
      const sotto = costoRicetta(c.sottoRicettaId, dati, memo, inCorso);
      const nome = dati.ricette.get(c.sottoRicettaId)?.nome ?? c.sottoRicettaId;
      const g = MASSA[c.unita] ? new Decimal(c.quantita).times(MASSA[c.unita] ?? 1) : null;
      if (g) pesoG = pesoG.plus(g);
      else pesoNoto = false;
      if (sotto.costoKg && g) costo = costo.plus(sotto.costoKg.times(g).dividedBy(1000));
      else mancanze.add(nome);
      for (const x of sotto.mancanze) mancanze.add(x);
    }
  }
  inCorso.delete(id);
  const pesoFinaleKg = pesoG
    .times(r.resaPercentuale ?? 100)
    .dividedBy(100)
    .dividedBy(1000);
  const esito = {
    costoKg: pesoNoto && pesoFinaleKg.gt(0) ? costo.dividedBy(pesoFinaleKg) : null,
    mancanze: [...mancanze],
  };
  memo.set(id, esito);
  return esito;
}

export const schemaParametriFoodCost = z.object({
  manodoperaKg: z.number().nonnegative().max(1_000_000).nullable(),
  energiaKg: z.number().nonnegative().max(1_000_000).nullable(),
  speseGeneraliPerc: z.number().min(0).max(1000).nullable(),
  imballoPezzo: z.number().nonnegative().max(1_000_000).nullable(),
  etichettaPezzo: z.number().nonnegative().max(1_000_000).nullable(),
  margineObiettivoPerc: z.number().min(0).lt(100).nullable(),
  ivaPerc: z.number().min(0).max(100).nullable(),
  /** Prezzo di vendita attuale dell'unità di vendita, IVA inclusa. */
  prezzoAttuale: z.number().nonnegative().max(1_000_000).nullable(),
});
export type ParametriFoodCost = z.infer<typeof schemaParametriFoodCost>;
export const PARAMETRI_FOOD_COST_VUOTI: ParametriFoodCost = {
  manodoperaKg: null,
  energiaKg: null,
  speseGeneraliPerc: null,
  imballoPezzo: null,
  etichettaPezzo: null,
  margineObiettivoPerc: null,
  ivaPerc: null,
  prezzoAttuale: null,
};

export interface FoodCost {
  /** `pz` se il prodotto ha il peso della porzione, altrimenti `kg`. */
  unitaVendita: 'pz' | 'kg';
  costoMaterieKg: Decimal | null;
  costoKg: Decimal | null;
  costoUnita: Decimal | null;
  foodCostPerc: Decimal | null;
  margineRealePerc: Decimal | null;
  /** IVA inclusa, dal margine obiettivo. */
  prezzoConsigliato: Decimal | null;
  sottoObiettivo: boolean;
  mancanze: string[];
  parametriMancanti: (keyof ParametriFoodCost)[];
}

/** Food cost di un prodotto dai costi della ricetta e dai parametri. */
export function foodCost(id: string, dati: DatiCosto, p: ParametriFoodCost): FoodCost {
  const r = dati.ricette.get(id);
  const base = costoRicetta(id, dati);
  const zero = (v: number | null) => new Decimal(v ?? 0);
  const parametriMancanti = (Object.keys(p) as (keyof ParametriFoodCost)[]).filter(
    (k) => p[k] === null,
  );
  const unitaVendita = r?.pesoPorzioneG ? 'pz' : 'kg';
  const pesoUnitaKg = r?.pesoPorzioneG
    ? new Decimal(r.pesoPorzioneG).dividedBy(1000)
    : new Decimal(1);
  const costoKg = base.costoKg
    ? base.costoKg
        .plus(zero(p.manodoperaKg))
        .plus(zero(p.energiaKg))
        .times(zero(p.speseGeneraliPerc).dividedBy(100).plus(1))
    : null;
  const costoUnita = costoKg
    ? costoKg.times(pesoUnitaKg).plus(zero(p.imballoPezzo)).plus(zero(p.etichettaPezzo))
    : null;
  const iva = zero(p.ivaPerc).dividedBy(100).plus(1);
  const netto = p.prezzoAttuale ? new Decimal(p.prezzoAttuale).dividedBy(iva) : null;
  const margineRealePerc =
    netto && costoUnita && netto.gt(0) ? netto.minus(costoUnita).dividedBy(netto).times(100) : null;
  const foodCostPerc =
    netto && base.costoKg && netto.gt(0)
      ? base.costoKg.times(pesoUnitaKg).dividedBy(netto).times(100)
      : null;
  const prezzoConsigliato =
    costoUnita && p.margineObiettivoPerc !== null
      ? costoUnita
          .dividedBy(new Decimal(1).minus(new Decimal(p.margineObiettivoPerc).dividedBy(100)))
          .times(iva)
      : null;
  return {
    unitaVendita,
    costoMaterieKg: base.costoKg,
    costoKg,
    costoUnita,
    foodCostPerc,
    margineRealePerc,
    prezzoConsigliato,
    sottoObiettivo:
      margineRealePerc !== null &&
      p.margineObiettivoPerc !== null &&
      margineRealePerc.lt(p.margineObiettivoPerc),
    mancanze: base.mancanze,
    parametriMancanti,
  };
}

/** Euro ai centesimi, percentuali al decimo (per le risposte dell'api). */
export const euroAiCentesimi = (d: Decimal | null) =>
  d === null ? null : d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
export const percentualeAlDecimo = (d: Decimal | null) =>
  d === null ? null : d.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber();

/**
 * Costo effettivo di un lotto di produzione: somma dei consumi × costo del lotto consumato,
 * diviso la quantità prodotta. `null` se un consumo non ha costo noto.
 */
export function costoEffettivoLotto(
  consumi: readonly { quantita: number; costoUnitario: number | null }[],
  quantitaProdotta: number,
): Decimal | null {
  if (!(quantitaProdotta > 0)) return null;
  let totale = new Decimal(0);
  for (const c of consumi) {
    if (c.costoUnitario === null) return null;
    totale = totale.plus(new Decimal(c.quantita).times(c.costoUnitario));
  }
  return totale.dividedBy(quantitaProdotta);
}

// ── contratto dell'api ──

export const schemaVoceFoodCost = z.object({
  ricettaId: z.uuid(),
  nome: z.string(),
  unitaVendita: z.enum(['pz', 'kg']),
  costoMaterieKg: z.number().nullable(),
  costoKg: z.number().nullable(),
  costoUnita: z.number().nullable(),
  foodCostPerc: z.number().nullable(),
  margineRealePerc: z.number().nullable(),
  prezzoConsigliato: z.number().nullable(),
  sottoObiettivo: z.boolean(),
  incompleto: z.boolean(),
  mancanze: z.array(z.string()),
  parametriMancanti: z.array(z.string()),
  parametri: schemaParametriFoodCost,
});
export type VoceFoodCost = z.infer<typeof schemaVoceFoodCost>;
export const schemaElencoFoodCost = z
  .object({ prodotti: z.array(schemaVoceFoodCost) })
  .meta({ id: 'ElencoFoodCost' });
export type ElencoFoodCost = z.infer<typeof schemaElencoFoodCost>;

export const schemaCostoLotto = z.object({
  costoUnitario: z.number().nonnegative().max(1_000_000),
  unita: z.enum(UNITA_COSTO_LOTTO),
});
export type CostoLotto = z.infer<typeof schemaCostoLotto>;
