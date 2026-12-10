/**
 * Motore di calcolo nutrizionale (F-302, corsia B): valori per 100 g e per porzione di una
 * ricetta dai valori delle materie prime (F-301), attraverso i semilavorati annidati (F-300),
 * tenendo conto della resa dopo la cottura. Funzione pura, aritmetica decimale (`decimal.js`).
 *
 * - Reg. (UE) 1169/2011 art. 31 par. 4 lett. b): calcolo dai valori degli ingredienti.
 * - Energia dai coefficienti dell'All. XIV (art. 31 par. 1).
 * - Ipotesi dichiarata: il calo di peso in cottura è acqua (i nutrienti restano).
 * - Gli arrotondamenti (`arrotondaNutriente`) valgono solo per la presentazione.
 * Fonte: docs/ricerche/F-302-calcolo-nutrizionale.md
 */
import Decimal from 'decimal.js';
import { z } from 'zod';
import { REGOLE_ARROTONDAMENTO } from './dati-normativi/arrotondamenti-nutrienti.js';
import { COEFFICIENTI_ENERGIA } from './dati-normativi/coefficienti-energia.js';
import {
  CODICI_NUTRIENTI,
  NUTRIENTI_OBBLIGATORI,
  type CodiceNutriente,
} from './dati-normativi/nutrienti-ue.js';
import type { Nutrienti, RiferimentoNutrienti } from './materie-prime.js';
import { LIVELLI_MAX_RICETTA, type UnitaIngrediente } from './ricette.js';

export * from './dati-normativi/arrotondamenti-nutrienti.js';
export * from './dati-normativi/coefficienti-energia.js';

const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
type Dec = InstanceType<typeof D>;

export interface MateriaPerCalcolo {
  nome: string;
  nutrienti: Nutrienti;
  riferimentoNutrienti: RiferimentoNutrienti;
  pesoUnitarioG: number | null;
  densitaGMl: number | null;
}

export interface RigaPerCalcolo {
  materiaPrimaId: string | null;
  sottoRicettaId: string | null;
  quantita: number;
  unita: UnitaIngrediente;
}

export interface RicettaPerCalcolo {
  nome: string;
  resaPercentuale: number | null;
  pesoPorzioneG: number | null;
  porzioniPerRicetta: number | null;
  righe: readonly RigaPerCalcolo[];
}

export const TIPI_AVVISO_NUTRIZIONE = [
  /** Quantità non convertibile in grammi (pezzi senza peso, volumi senza densità…). */
  'conversione',
  /** Materia prima senza alcuni nutrienti obbligatori: totale incompleto. */
  'nutrienti_mancanti',
  /** Ingrediente non trovato (materia prima o semilavorato). */
  'ingrediente_assente',
  /** Semilavorati annidati oltre il limite o in ciclo. */
  'annidamento',
  /** Ricetta senza ingredienti. */
  'vuota',
] as const;
export type TipoAvvisoNutrizione = (typeof TIPI_AVVISO_NUTRIZIONE)[number];

const schemaValore = z.object({ valore: z.number(), completo: z.boolean() });
const schemaValori = z.record(z.enum(CODICI_NUTRIENTI), schemaValore);

export const schemaNutrizioneRicetta = z
  .object({
    /** Somma dei pesi degli ingredienti (g), `null` se una riga non è convertibile. */
    pesoIngredientiG: z.number().nullable(),
    /** Peso dopo la resa (g). */
    pesoFinaleG: z.number().nullable(),
    /** Valori per 100 g di prodotto finito (energia dai coefficienti dell'All. XIV). */
    per100g: schemaValori.nullable(),
    /** Somma delle energie dichiarate dagli ingredienti, per 100 g (confronto). */
    energiaIngredienti: z
      .object({ kj: z.number(), kcal: z.number(), completo: z.boolean() })
      .nullable(),
    pesoPorzioneG: z.number().nullable(),
    perPorzione: schemaValori.nullable(),
    avvisi: z.array(
      z.object({
        tipo: z.enum(TIPI_AVVISO_NUTRIZIONE),
        /** Ingrediente o ricetta interessata. */
        nome: z.string(),
        unita: z.string().optional(),
        nutrienti: z.array(z.enum(CODICI_NUTRIENTI)).optional(),
      }),
    ),
  })
  .meta({ id: 'NutrizioneRicetta' });
export type NutrizioneRicetta = z.infer<typeof schemaNutrizioneRicetta>;
export type AvvisoNutrizione = NutrizioneRicetta['avvisi'][number];

/** Nutrienti che si sommano dagli ingredienti (l'energia si ricalcola). */
const SOMMATI = CODICI_NUTRIENTI.filter((c) => c !== 'energia_kj' && c !== 'energia_kcal');

interface Parziale {
  /** Quantità assolute (g di nutriente, kJ/kcal dichiarate) e completezza. */
  totali: Map<CodiceNutriente, { v: Dec; completo: boolean }>;
  massaG: Dec | null;
  pesoFinaleG: Dec | null;
  avvisi: AvvisoNutrizione[];
}

/** Grammi e millilitri di una quantità di materia prima, quando ricavabili. */
function quantitaMateria(
  r: RigaPerCalcolo,
  m: MateriaPerCalcolo,
): { g: Dec | null; ml: Dec | null } {
  const q = new D(r.quantita);
  const dens = m.densitaGMl === null ? null : new D(m.densitaGMl);
  const pz = m.pesoUnitarioG === null ? null : new D(m.pesoUnitarioG);
  let g: Dec | null = null;
  let ml: Dec | null = null;
  if (r.unita === 'g') g = q;
  else if (r.unita === 'kg') g = q.mul(1000);
  else if (r.unita === 'ml') ml = q;
  else if (r.unita === 'l') ml = q.mul(1000);
  else g = pz ? q.mul(pz) : null;
  if (g === null && ml !== null && dens) g = ml.mul(dens);
  if (ml === null && g !== null && dens) ml = g.div(dens);
  return { g, ml };
}

/** Grammi di una riga di materia prima (F-304: ordine ponderale), `null` se non ricavabili. */
export function grammiMateria(r: RigaPerCalcolo, m: MateriaPerCalcolo): number | null {
  const g = quantitaMateria(r, m).g;
  return g ? numero(g) : null;
}

function vuoto(): Parziale['totali'] {
  return new Map(CODICI_NUTRIENTI.map((c) => [c, { v: new D(0), completo: true }]));
}

function aggiungi(
  tot: Parziale['totali'],
  codice: CodiceNutriente,
  valore: Dec | null,
  completo: boolean,
) {
  const t = tot.get(codice) ?? { v: new D(0), completo: true };
  tot.set(codice, { v: valore ? t.v.add(valore) : t.v, completo: t.completo && completo });
}

/** Valori per 100 g da totali assoluti e peso; energia dai coefficienti dell'All. XIV. */
function per100(
  tot: Parziale['totali'],
  pesoG: Dec,
): Map<CodiceNutriente, { v: Dec; completo: boolean }> {
  const fuori = new Map<CodiceNutriente, { v: Dec; completo: boolean }>();
  for (const c of SOMMATI) {
    const t = tot.get(c) ?? { v: new D(0), completo: false };
    fuori.set(c, { v: t.v.mul(100).div(pesoG), completo: t.completo });
  }
  const val = (c: CodiceNutriente) => fuori.get(c)?.v ?? new D(0);
  const polioli = val('polioli');
  const carbo = D.max(val('carboidrati').sub(polioli), 0);
  const k = COEFFICIENTI_ENERGIA;
  const energia = (u: 'kj' | 'kcal') =>
    carbo
      .mul(k.carboidratiSenzaPolioli[u])
      .add(polioli.mul(k.polioli[u]))
      .add(val('proteine').mul(k.proteine[u]))
      .add(val('grassi').mul(k.grassi[u]))
      .add(val('fibre').mul(k.fibre[u]));
  const completa = (['grassi', 'carboidrati', 'proteine'] as const).every(
    (c) => fuori.get(c)?.completo,
  );
  fuori.set('energia_kj', { v: energia('kj'), completo: completa });
  fuori.set('energia_kcal', { v: energia('kcal'), completo: completa });
  return fuori;
}

const numero = (d: Dec) => d.toDecimalPlaces(6).toNumber();
const pubblici = (m: Map<CodiceNutriente, { v: Dec; completo: boolean }>) =>
  Object.fromEntries(
    CODICI_NUTRIENTI.map((c) => {
      const x = m.get(c) ?? { v: new D(0), completo: false };
      return [c, { valore: numero(x.v), completo: x.completo }];
    }),
  ) as NutrizioneRicetta['per100g'] & object;

/**
 * Calcola i valori nutrizionali della ricetta `id`. `ricette` e `materie` contengono almeno
 * le ricette e le materie prime dell'albero; quelle mancanti producono un avviso.
 */
export function calcolaNutrizione(
  id: string,
  ricette: ReadonlyMap<string, RicettaPerCalcolo>,
  materie: ReadonlyMap<string, MateriaPerCalcolo>,
): NutrizioneRicetta {
  const memo = new Map<string, Parziale>();

  function visita(rid: string, percorso: readonly string[]): Parziale | null {
    const ricetta = ricette.get(rid);
    if (!ricetta) return null;
    const noto = memo.get(rid);
    if (noto) return noto;
    const avvisi: AvvisoNutrizione[] = [];
    const totali = vuoto();
    let massa: Dec | null = new D(0);
    if (ricetta.righe.length === 0) avvisi.push({ tipo: 'vuota', nome: ricetta.nome });
    for (const r of ricetta.righe) {
      if (r.materiaPrimaId !== null) {
        const m = materie.get(r.materiaPrimaId);
        if (!m) {
          avvisi.push({ tipo: 'ingrediente_assente', nome: ricetta.nome });
          for (const c of CODICI_NUTRIENTI) aggiungi(totali, c, null, false);
          massa = null;
          continue;
        }
        const { g, ml } = quantitaMateria(r, m);
        const base = m.riferimentoNutrienti === '100ml' ? ml : g;
        if (g === null || base === null)
          avvisi.push({ tipo: 'conversione', nome: m.nome, unita: r.unita });
        massa = massa && g ? massa.add(g) : null;
        const fattore = base ? base.div(100) : null;
        const mancanti: CodiceNutriente[] = [];
        for (const c of CODICI_NUTRIENTI) {
          const v = m.nutrienti[c];
          if (v === undefined) mancanti.push(c);
          aggiungi(
            totali,
            c,
            fattore && v !== undefined ? fattore.mul(v) : null,
            fattore !== null && v !== undefined,
          );
        }
        const obbligatoriMancanti = mancanti.filter((c) => NUTRIENTI_OBBLIGATORI.includes(c));
        if (obbligatoriMancanti.length > 0)
          avvisi.push({ tipo: 'nutrienti_mancanti', nome: m.nome, nutrienti: obbligatoriMancanti });
      } else if (r.sottoRicettaId !== null) {
        const sid = r.sottoRicettaId;
        const sotto = ricette.get(sid);
        if (percorso.includes(sid) || percorso.length >= LIVELLI_MAX_RICETTA) {
          avvisi.push({ tipo: 'annidamento', nome: sotto?.nome ?? ricetta.nome });
          for (const c of CODICI_NUTRIENTI) aggiungi(totali, c, null, false);
          massa = null;
          continue;
        }
        const p = visita(sid, [...percorso, sid]);
        if (!p || !sotto) {
          avvisi.push({ tipo: 'ingrediente_assente', nome: ricetta.nome });
          for (const c of CODICI_NUTRIENTI) aggiungi(totali, c, null, false);
          massa = null;
          continue;
        }
        avvisi.push(...p.avvisi);
        const q = new D(r.quantita);
        const g = r.unita === 'g' ? q : r.unita === 'kg' ? q.mul(1000) : null;
        if (g === null) avvisi.push({ tipo: 'conversione', nome: sotto.nome, unita: r.unita });
        massa = massa && g ? massa.add(g) : null;
        // Quota del semilavorato finito usata: g / peso finale del semilavorato.
        const quota = g && p.pesoFinaleG && !p.pesoFinaleG.isZero() ? g.div(p.pesoFinaleG) : null;
        for (const c of CODICI_NUTRIENTI) {
          const t = p.totali.get(c);
          aggiungi(totali, c, quota && t ? t.v.mul(quota) : null, quota !== null && !!t?.completo);
        }
      }
    }
    const resa = ricetta.resaPercentuale;
    const pesoFinale = massa && resa !== null ? massa.mul(resa).div(100) : massa;
    const fuori: Parziale = { totali, massaG: massa, pesoFinaleG: pesoFinale, avvisi };
    memo.set(rid, fuori);
    return fuori;
  }

  const ricetta = ricette.get(id);
  const p = visita(id, [id]);
  if (!ricetta || !p)
    return {
      pesoIngredientiG: null,
      pesoFinaleG: null,
      per100g: null,
      energiaIngredienti: null,
      pesoPorzioneG: null,
      perPorzione: null,
      avvisi: [{ tipo: 'ingrediente_assente', nome: '' }],
    };
  const avvisi = unici(p.avvisi);
  const peso = p.pesoFinaleG;
  if (!peso || peso.isZero())
    return {
      pesoIngredientiG: p.massaG ? numero(p.massaG) : null,
      pesoFinaleG: peso ? numero(peso) : null,
      per100g: null,
      energiaIngredienti: null,
      pesoPorzioneG: ricetta.pesoPorzioneG,
      perPorzione: null,
      avvisi,
    };
  const cento = per100(p.totali, peso);
  const dichiarata = (c: 'energia_kj' | 'energia_kcal') => {
    const t = p.totali.get(c) ?? { v: new D(0), completo: false };
    return { v: t.v.mul(100).div(peso), completo: t.completo };
  };
  const kj = dichiarata('energia_kj');
  const kcal = dichiarata('energia_kcal');
  const pesoPorzione =
    ricetta.pesoPorzioneG !== null
      ? new D(ricetta.pesoPorzioneG)
      : ricetta.porzioniPerRicetta
        ? peso.div(ricetta.porzioniPerRicetta)
        : null;
  const porzione = pesoPorzione
    ? new Map(
        [...cento].map(([c, x]) => [
          c,
          { v: x.v.mul(pesoPorzione).div(100), completo: x.completo },
        ]),
      )
    : null;
  return {
    pesoIngredientiG: p.massaG ? numero(p.massaG) : null,
    pesoFinaleG: numero(peso),
    per100g: pubblici(cento),
    energiaIngredienti: {
      kj: numero(kj.v),
      kcal: numero(kcal.v),
      completo: kj.completo && kcal.completo,
    },
    pesoPorzioneG: pesoPorzione ? numero(pesoPorzione) : null,
    perPorzione: porzione ? pubblici(porzione) : null,
    avvisi,
  };
}

function unici(avvisi: readonly AvvisoNutrizione[]): AvvisoNutrizione[] {
  const visti = new Set<string>();
  return avvisi.filter((a) => {
    const k = JSON.stringify(a);
    if (visti.has(k)) return false;
    visti.add(k);
    return true;
  });
}

export interface ValoreArrotondato {
  /** Valore arrotondato (0 sotto la soglia). */
  valore: number;
  /** Sotto la soglia: si può dichiarare «0» oppure «< soglia». */
  sottoSoglia: boolean;
  /** Testo proposto, con la virgola decimale (es. «12», «0,8», «< 0,5»). */
  testo: string;
}

/**
 * Arrotonda un valore per 100 g/ml secondo `REGOLE_ARROTONDAMENTO` (ESEMPIO – fonte:
 * docs/ricerche/F-302-calcolo-nutrizionale.md, da validare).
 */
export function arrotondaNutriente(codice: CodiceNutriente, valore: number): ValoreArrotondato {
  const regola = REGOLE_ARROTONDAMENTO[codice];
  const v = new D(Math.max(0, valore));
  const virgola = (s: string) => s.replace('.', ',');
  if (regola.soglia !== null && v.lte(regola.soglia)) {
    const s = new D(regola.sottoSogliaTesto ?? regola.soglia).toString();
    return { valore: 0, sottoSoglia: true, testo: `< ${virgola(s)}` };
  }
  const arrotonda = (x: Dec) => {
    const f = regola.fasce.find((y) => x.gte(y.da)) ?? regola.fasce[regola.fasce.length - 1];
    const d = f?.decimali ?? 0;
    return { r: x.toDecimalPlaces(d, Decimal.ROUND_HALF_UP), d };
  };
  // Se l'arrotondamento porta il valore nella fascia superiore (9,96 → 10,0), vale quella.
  let { r, d: decimali } = arrotonda(v);
  const di = arrotonda(r);
  if (di.d !== decimali) ({ r, d: decimali } = arrotonda(r));
  return { valore: r.toNumber(), sottoSoglia: false, testo: virgola(r.toFixed(decimali)) };
}
