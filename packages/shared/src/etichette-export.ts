/**
 * Bozza di etichetta per l'esportazione (F-310, corsia B): dalla ricetta e dai dati
 * dell'etichetta UE, la dichiarazione «Contains» con i nomi richiesti dal paese, la tabella
 * nutrizionale con gli arrotondamenti del paese e l'elenco di ciò che manca. Nessun valore
 * inventato: i nutrienti che il software non conosce restano «da completare».
 * Fonte: docs/ricerche/F-310-etichette-export.md
 */
import Decimal from 'decimal.js';
import { z } from 'zod';
import { allergeniRicetta, type MateriaAllergeni, type RicettaAllergeni } from './allergeni.js';
import { CODICI_ALLERGENI } from './dati-normativi/allergeni-ue.js';
import {
  MERCATI_ETICHETTA,
  MERCATI_EXPORT,
  MG_SODIO_PER_G_SALE,
  SPECIFICHE_ALLERGENE,
  type FasciaExport,
  type MercatoExport,
  type RigaPannelloExport,
} from './dati-normativi/etichette-export.js';
import type { DatiEtichetta } from './etichetta.js';
import {
  calcolaNutrizione,
  type MateriaPerCalcolo,
  type NutrizioneRicetta,
  type RicettaPerCalcolo,
} from './nutrizione.js';

export * from './dati-normativi/etichette-export.js';

const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export const MANCANZE_EXPORT = [
  /** Denominazione e ingredienti sono in italiano: traduzione da completare. */
  'traduzione',
  /** Canada: indicazioni anche in francese (B.01.012). */
  'francese',
  'porzione',
  /** Nutrienti richiesti dal paese che il software non conosce. */
  'nutrienti_assenti',
  /** Nutrienti con dati delle materie prime incompleti. */
  'nutrienti_incompleti',
  'allergeni_non_indicati',
  /** Allergeni UE più generici del nome richiesto (specie, cereale). */
  'specificare',
] as const;
export type MancanzaExport = (typeof MANCANZE_EXPORT)[number];

export const schemaEtichettaExport = z
  .object({
    mercato: z.enum(MERCATI_EXPORT),
    denominazione: z.string(),
    /** «Contains: …» con i nomi del paese; `null` senza allergeni previsti nel paese. */
    contiene: z
      .object({
        titolo: z.string(),
        voci: z.array(
          z.object({ nome: z.string(), specifica: z.enum(SPECIFICHE_ALLERGENE).nullable() }),
        ),
      })
      .nullable(),
    /** Allergeni UE presenti che il paese non richiede nella dichiarazione. */
    nonPrevisti: z.array(z.enum(CODICI_ALLERGENI)),
    pannello: z.object({
      titolo: z.string(),
      porzioneG: z.number().nullable(),
      /** Intestazioni: per porzione ed eventualmente per 100 g. */
      colonne: z.array(z.enum(['porzione', '100g'])),
      /** Mostra la colonna %DV (Stati Uniti e Canada). */
      vd: z.boolean(),
      righe: z.array(
        z.object({
          nome: z.string(),
          rientro: z.boolean(),
          /** Valore per colonna; `null` = da completare. */
          valori: z.array(z.string().nullable()),
          /** «12%»; `null` = da completare o senza %DV (`conVd` falso). */
          percentuale: z.string().nullable(),
          conVd: z.boolean(),
        }),
      ),
    }),
    mancanze: z.array(z.object({ codice: z.enum(MANCANZE_EXPORT), dettagli: z.array(z.string()) })),
    fonti: z.array(z.string()),
  })
  .meta({ id: 'EtichettaExport' });
export type EtichettaExport = z.infer<typeof schemaEtichettaExport>;

/** Numero con il punto decimale e senza zeri superflui («2.5», «10»). */
const testoNumero = (d: InstanceType<typeof D>) => d.toString();

export interface ValoreExport {
  /** Valore dichiarato (0 per «zero» e per le diciture «less than»). */
  valore: number;
  testo: string;
  /** Dicitura della norma («less than 1 g») al posto del numero. */
  dicitura: boolean;
}

/** Arrotonda `v` con la prima fascia applicabile della regola del paese. */
export function arrotondaExport(regola: readonly FasciaExport[], v: number): ValoreExport {
  const x = new D(Math.max(0, v));
  const f =
    regola.find(
      (r) => (r.lt === undefined || x.lt(r.lt)) && (r.lte === undefined || x.lte(r.lte)),
    ) ?? regola[regola.length - 1];
  if (!f || f.zero) return { valore: 0, testo: '0', dicitura: false };
  if (f.testo !== undefined) return { valore: 0, testo: f.testo, dicitura: true };
  if (f.cifre !== undefined) {
    const r = x.isZero() ? x : x.toSignificantDigits(f.cifre, Decimal.ROUND_HALF_UP);
    return { valore: r.toNumber(), testo: testoNumero(r), dicitura: false };
  }
  const passo = new D(f.passo ?? 1);
  const r = x.div(passo).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).mul(passo);
  return { valore: r.toNumber(), testo: testoNumero(r), dicitura: false };
}

type Valori = NonNullable<NutrizioneRicetta['per100g']>;

/** Valore della riga dai nutrienti calcolati; `null` se incompleto. */
function valoreRiga(riga: RigaPannelloExport, v: Valori): number | null {
  if (riga.da === null) return null;
  if (riga.da === 'sodio') {
    const sale = v.sale;
    return sale.completo ? new D(sale.valore).mul(MG_SODIO_PER_G_SALE).toNumber() : null;
  }
  const n = v[riga.da];
  return n.completo ? n.valore : null;
}

function testoRiga(riga: RigaPannelloExport, x: ValoreExport, kcal: ValoreExport | null): string {
  if (x.dicitura) return x.testo;
  switch (riga.unita) {
    case 'kcal':
      return x.testo;
    case 'kj':
      return kcal ? `${x.testo} kJ (${kcal.testo} Cal)` : `${x.testo} kJ`;
    default:
      return `${x.testo} ${riga.unita}`;
  }
}

/** Compone la bozza di etichetta della ricetta `id` per il mercato scelto. */
export function componiEtichettaExport(
  id: string,
  ricette: ReadonlyMap<string, RicettaPerCalcolo & RicettaAllergeni>,
  materie: ReadonlyMap<string, MateriaPerCalcolo & MateriaAllergeni>,
  dati: DatiEtichetta,
  mercato: MercatoExport,
): EtichettaExport {
  const m = MERCATI_ETICHETTA[mercato];
  const mancanze = new Map<MancanzaExport, string[]>();
  const aggiungi = (c: MancanzaExport, d?: string) => {
    const l = mancanze.get(c) ?? [];
    if (d !== undefined && !l.includes(d)) l.push(d);
    mancanze.set(c, l);
  };
  aggiungi('traduzione');
  if (m.lingue.includes('fr')) aggiungi('francese');

  const allergeni = allergeniRicetta(id, ricette, materie);
  for (const n of allergeni.nonIndicati) aggiungi('allergeni_non_indicati', n);
  const voci: NonNullable<EtichettaExport['contiene']>['voci'] = [];
  const nonPrevisti: EtichettaExport['nonPrevisti'] = [];
  for (const c of allergeni.contiene) {
    const a = m.allergeni[c];
    if (a.nome === null) {
      nonPrevisti.push(c);
      continue;
    }
    voci.push({ nome: a.nome, specifica: a.specifica ?? null });
    if (a.specifica) aggiungi('specificare', a.specifica);
  }

  const n = calcolaNutrizione(id, ricette, materie);
  const porzioneG = n.pesoPorzioneG;
  if (porzioneG === null) aggiungi('porzione');
  const colonne: EtichettaExport['pannello']['colonne'] = m.pannello.per100g
    ? ['porzione', '100g']
    : ['porzione'];
  const basi = colonne.map((c) => (c === 'porzione' ? n.perPorzione : n.per100g));
  const kcalRiga = m.pannello.righe.find((r) => r.unita === 'kj');
  const righe = m.pannello.righe.map((riga) => {
    if (riga.da === null) aggiungi('nutrienti_assenti', riga.nome);
    let dichiarato: ValoreExport | null = null;
    const valori = basi.map((base, i) => {
      const v = base ? valoreRiga(riga, base) : null;
      if (riga.da !== null && base && v === null) aggiungi('nutrienti_incompleti', riga.nome);
      if (v === null) return null;
      const x = arrotondaExport(riga.regola, v);
      if (i === 0) dichiarato = x;
      const kcal =
        riga === kcalRiga && m.pannello.energiaKj && base?.energia_kcal.completo
          ? arrotondaExport(riga.regola, base.energia_kcal.valore)
          : null;
      return testoRiga(riga, x, kcal);
    });
    const conVd = riga.vd !== undefined || riga.vdDaCompletare === true;
    const d = dichiarato as ValoreExport | null;
    const percentuale =
      riga.vd !== undefined && d !== null
        ? `${new D(d.valore).div(riga.vd).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString()}%`
        : null;
    return { nome: riga.nome, rientro: riga.rientro === true, valori, percentuale, conVd };
  });

  return {
    mercato,
    denominazione: dati.denominazione ?? ricette.get(id)?.nome ?? '',
    contiene: voci.length > 0 ? { titolo: m.titoloContiene, voci } : null,
    nonPrevisti,
    pannello: {
      titolo: m.pannello.titolo,
      porzioneG,
      colonne,
      vd: m.pannello.righe.some((r) => r.vd !== undefined),
      righe,
    },
    mancanze: MANCANZE_EXPORT.filter((c) => mancanze.has(c)).map((codice) => ({
      codice,
      dettagli: mancanze.get(codice) ?? [],
    })),
    fonti: [...m.fonti],
  };
}
