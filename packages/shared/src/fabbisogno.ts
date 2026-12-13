/**
 * F-243 (corsia A): fabbisogno degli ingredienti dalla ricetta (F-300) e proposta dei lotti in
 * ordine di scadenza (FEFO: first expired, first out). Funzioni pure con `decimal.js`: niente
 * errori di virgola mobile sulle quantità. Nessun valore normativo: resa, porzioni e composizione
 * le inserisce l'azienda; il FEFO è solo l'ordine della proposta, chi produce la può cambiare.
 */
import Decimal from 'decimal.js';
import { z } from 'zod';

/** Precisione delle quantità salvate (`numeric(12,3)`). */
const DECIMALI = 3;
const arrotonda = (d: Decimal) => d.toDecimalPlaces(DECIMALI, Decimal.ROUND_HALF_UP);

/** Unità convertibili tra loro: massa e volume (nessuna densità: ml ≠ g). */
const FATTORI: Record<string, { gruppo: 'massa' | 'volume'; base: number }> = {
  g: { gruppo: 'massa', base: 1 },
  kg: { gruppo: 'massa', base: 1000 },
  ml: { gruppo: 'volume', base: 1 },
  l: { gruppo: 'volume', base: 1000 },
};

/** Converte `q` da un'unità all'altra; `null` se non convertibili (es. pz → kg). */
export function convertiQuantita(q: Decimal.Value, da: string, a: string): Decimal | null {
  if (da === a) return new Decimal(q);
  const f = FATTORI[da];
  const t = FATTORI[a];
  if (!f || !t || f.gruppo !== t.gruppo) return null;
  return new Decimal(q).times(f.base).dividedBy(t.base);
}

export interface RicettaPerFabbisogno {
  composizione: readonly { quantita: number; unita: string }[];
  /** Peso finale / peso degli ingredienti × 100; `null` = non indicata (nessun calo). */
  resaPercentuale: number | null;
  porzioniPerRicetta: number | null;
}

/**
 * Dosi della ricetta necessarie per produrre `quantita` `unita` di prodotto.
 * - massa (g/kg) o volume (ml/l): tutte le righe della composizione nello stesso gruppo; la
 *   quantità della ricetta è la somma delle righe × resa / 100 (resa non indicata = 100);
 * - pezzi (`pz`): con le porzioni per ricetta indicate, un pezzo = una porzione;
 * - altrimenti `null`: le dosi le scrive chi produce.
 */
export function dosiPerQuantita(
  r: RicettaPerFabbisogno,
  quantita: number,
  unita: string,
): Decimal | null {
  if (!(quantita > 0) || r.composizione.length === 0) return null;
  if (unita === 'pz') {
    return r.porzioniPerRicetta ? new Decimal(quantita).dividedBy(r.porzioniPerRicetta) : null;
  }
  const gruppo = FATTORI[unita]?.gruppo;
  if (!gruppo) return null;
  let totale = new Decimal(0);
  for (const c of r.composizione) {
    const base = FATTORI[c.unita];
    if (base?.gruppo !== gruppo) return null;
    totale = totale.plus(new Decimal(c.quantita).times(base.base));
  }
  const resa = new Decimal(r.resaPercentuale ?? 100).dividedBy(100);
  const prodottoPerDose = totale.times(resa);
  if (prodottoPerDose.isZero()) return null;
  const richiesto = new Decimal(quantita).times(FATTORI[unita]?.base ?? 1);
  return richiesto.dividedBy(prodottoPerDose);
}

/** Numero ai millesimi (per le risposte dell'api, che non usa `decimal.js`). */
export function millesimi(v: Decimal.Value): number {
  return arrotonda(new Decimal(v)).toNumber();
}

/** Quantità di un ingrediente per `dosi` dosi della ricetta, ai millesimi. */
export function quantitaIngrediente(quantitaPerDose: number, dosi: Decimal.Value): Decimal {
  return arrotonda(new Decimal(quantitaPerDose).times(dosi));
}

export interface LottoCandidato {
  id: string;
  scadenza: string | null;
  /** `null`: quantità non indicata all'arrivo (giacenza sconosciuta). */
  residuo: number | null;
  unita: string | null;
  /** Ricevuto con esito non conforme (respinto o accettato con riserva). */
  respinto?: boolean;
}

export interface Prelievo {
  lottoId: string;
  /** Nell'unità del lotto (quella che si scala dal residuo). */
  quantita: Decimal;
}

export interface PropostaFefo {
  prelievi: Prelievo[];
  /** Nell'unità dell'ingrediente; zero se il fabbisogno è coperto. */
  mancante: Decimal;
  esclusi: { scaduti: number; respinti: number; unitaDiverse: number };
}

/**
 * Proposta FEFO: i lotti in ordine di scadenza (senza scadenza in fondo, a parità l'ordine
 * dato), saltando scaduti (scadenza prima di `oggi`), respinti, esauriti e quelli in un'unità
 * non convertibile; da ognuno si preleva fino al residuo. Un lotto senza quantità indicata
 * copre tutto il resto (la giacenza non si conosce: lo controlla chi produce).
 */
export function proponiFefo(
  fabbisogno: { quantita: Decimal.Value; unita: string },
  lotti: readonly LottoCandidato[],
  oggi: string,
): PropostaFefo {
  const esclusi = { scaduti: 0, respinti: 0, unitaDiverse: 0 };
  const ordinati = lotti
    .map((l, i) => ({ l, i }))
    .sort((a, b) => {
      const sa = a.l.scadenza ?? '9999-12-31';
      const sb = b.l.scadenza ?? '9999-12-31';
      return sa === sb ? a.i - b.i : sa < sb ? -1 : 1;
    })
    .map((x) => x.l);
  let resto = new Decimal(fabbisogno.quantita);
  const prelievi: Prelievo[] = [];
  for (const l of ordinati) {
    if (resto.lte(0)) break;
    if (l.scadenza !== null && l.scadenza < oggi) {
      esclusi.scaduti++;
      continue;
    }
    if (l.respinto) {
      esclusi.respinti++;
      continue;
    }
    const unita = l.unita ?? fabbisogno.unita;
    const restoNelLotto = convertiQuantita(resto, fabbisogno.unita, unita);
    if (!restoNelLotto) {
      esclusi.unitaDiverse++;
      continue;
    }
    if (l.residuo === null) {
      prelievi.push({ lottoId: l.id, quantita: arrotonda(restoNelLotto) });
      resto = new Decimal(0);
      break;
    }
    if (l.residuo <= 0) continue;
    const preso = Decimal.min(restoNelLotto, l.residuo);
    const presoArr = arrotonda(preso);
    if (presoArr.lte(0)) continue;
    prelievi.push({ lottoId: l.id, quantita: presoArr });
    const presoInIngrediente = convertiQuantita(preso, unita, fabbisogno.unita) ?? preso;
    resto = resto.minus(presoInIngrediente);
  }
  const mancante = arrotonda(Decimal.max(resto, 0));
  return { prelievi, mancante, esclusi };
}

// ── contratto dell'api ──

export const schemaFiltriFabbisogno = z.object({
  ricettaId: z.uuid(),
  quantita: z.coerce.number().positive().max(1_000_000).optional(),
  unita: z.string().max(20).optional(),
  /** Dosi scritte da chi produce: prevalgono sul calcolo. */
  dosi: z.coerce.number().positive().max(100_000).optional(),
});
export type FiltriFabbisogno = z.input<typeof schemaFiltriFabbisogno>;

export const schemaPrelievoProposto = z.object({
  tipo: z.enum(['materia', 'produzione']),
  lottoId: z.uuid(),
  codice: z.string(),
  scadenza: z.iso.date().nullable(),
  quantita: z.number(),
  unita: z.string().nullable(),
});
export type PrelievoProposto = z.infer<typeof schemaPrelievoProposto>;

export const schemaRigaFabbisogno = z.object({
  posizione: z.number().int(),
  materiaPrimaId: z.uuid().nullable(),
  sottoRicettaId: z.uuid().nullable(),
  nome: z.string(),
  /** `null` se le dosi non si possono calcolare. */
  quantita: z.number().nullable(),
  unita: z.string(),
  prelievi: z.array(schemaPrelievoProposto),
  mancante: z.number(),
  esclusi: z.object({
    scaduti: z.number().int(),
    respinti: z.number().int(),
    unitaDiverse: z.number().int(),
  }),
});
export type RigaFabbisogno = z.infer<typeof schemaRigaFabbisogno>;

export const schemaFabbisogno = z
  .object({
    ricettaId: z.uuid(),
    /** Dosi della ricetta usate (ai millesimi); `null` se non calcolabili e non indicate. */
    dosi: z.number().nullable(),
    dosiCalcolate: z.boolean(),
    resaIndicata: z.boolean(),
    righe: z.array(schemaRigaFabbisogno),
  })
  .meta({ id: 'Fabbisogno' });
export type Fabbisogno = z.infer<typeof schemaFabbisogno>;
