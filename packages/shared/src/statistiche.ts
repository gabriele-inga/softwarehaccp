/**
 * F-208 (corsia A): statistiche della sede su un periodo (produzione, consumi con
 * valore, fornitori, clienti, scadenze con giacenza, richiami con durata, costi dei lotti).
 * Una tabella per report: colonne con etichetta e formato, righe e totali. I valori in euro
 * (consumi, acquistato, costi) si calcolano qui con `decimal.js` dai costi d'acquisto dei lotti
 * (F-207) e si mostrano solo a chi vede l'anagrafica. Nessun valore normativo.
 */
import Decimal from 'decimal.js';
import { z } from 'zod';
import { convertiQuantita } from './fabbisogno.js';

export const TIPI_STATISTICHE = [
  'produzione',
  'consumi',
  'fornitori',
  'clienti',
  'scadenze',
  'richiami',
  'costi',
] as const;
export type TipoStatistica = (typeof TIPI_STATISTICHE)[number];

/** Report fatti solo di valori economici: servono `anagrafica` in lettura. */
export const STATISTICHE_ECONOMICHE: readonly TipoStatistica[] = ['costi'];

export const FORMATI_COLONNA_STATISTICA = ['testo', 'numero', 'euro', 'data', 'durata'] as const;
export type FormatoColonnaStatistica = (typeof FORMATI_COLONNA_STATISTICA)[number];

export interface ColonnaStatistica {
  chiave: string;
  etichetta: string;
  formato: FormatoColonnaStatistica;
  /** Valore economico: tolto a chi non vede l'anagrafica. */
  economica?: boolean;
  /** Sommata nella riga dei totali. */
  totale?: boolean;
}

/** Colonne di ogni report (etichette usate anche come intestazione del CSV). */
export const COLONNE_STATISTICHE: Record<TipoStatistica, readonly ColonnaStatistica[]> = {
  produzione: [
    { chiave: 'prodotto', etichetta: 'Prodotto', formato: 'testo' },
    { chiave: 'lotti', etichetta: 'Lotti', formato: 'numero', totale: true },
    { chiave: 'quantita', etichetta: 'Quantità prodotta', formato: 'numero' },
    { chiave: 'unita', etichetta: 'Unità', formato: 'testo' },
    { chiave: 'bloccati', etichetta: 'Bloccati o richiamati', formato: 'numero', totale: true },
  ],
  consumi: [
    { chiave: 'materia', etichetta: 'Materia prima', formato: 'testo' },
    { chiave: 'lotti', etichetta: 'Lotti usati', formato: 'numero', totale: true },
    { chiave: 'quantita', etichetta: 'Quantità consumata', formato: 'numero' },
    { chiave: 'unita', etichetta: 'Unità', formato: 'testo' },
    { chiave: 'valore', etichetta: 'Valore (€)', formato: 'euro', economica: true, totale: true },
  ],
  fornitori: [
    { chiave: 'fornitore', etichetta: 'Fornitore', formato: 'testo' },
    { chiave: 'consegne', etichetta: 'Consegne', formato: 'numero', totale: true },
    { chiave: 'lotti', etichetta: 'Lotti ricevuti', formato: 'numero', totale: true },
    { chiave: 'respinti', etichetta: 'Lotti non conformi', formato: 'numero', totale: true },
    { chiave: 'nc', etichetta: 'Non conformità', formato: 'numero', totale: true },
    {
      chiave: 'acquistato',
      etichetta: 'Acquistato (€)',
      formato: 'euro',
      economica: true,
      totale: true,
    },
  ],
  clienti: [
    { chiave: 'cliente', etichetta: 'Cliente', formato: 'testo' },
    { chiave: 'spedizioni', etichetta: 'Spedizioni', formato: 'numero' },
    { chiave: 'lotti', etichetta: 'Lotti spediti', formato: 'numero' },
    { chiave: 'quantita', etichetta: 'Quantità spedita', formato: 'numero' },
    { chiave: 'unita', etichetta: 'Unità', formato: 'testo' },
  ],
  scadenze: [
    { chiave: 'scadenza', etichetta: 'Scadenza', formato: 'data' },
    { chiave: 'tipo', etichetta: 'Tipo', formato: 'testo' },
    { chiave: 'codice', etichetta: 'Lotto', formato: 'testo' },
    { chiave: 'nome', etichetta: 'Materia prima o prodotto', formato: 'testo' },
    { chiave: 'residuo', etichetta: 'Giacenza', formato: 'numero' },
    { chiave: 'unita', etichetta: 'Unità', formato: 'testo' },
  ],
  richiami: [
    { chiave: 'apertoIl', etichetta: 'Aperto il', formato: 'data' },
    { chiave: 'tipo', etichetta: 'Tipo', formato: 'testo' },
    { chiave: 'origine', etichetta: 'Lotto di origine', formato: 'testo' },
    { chiave: 'motivo', etichetta: 'Motivo', formato: 'testo' },
    { chiave: 'lottiBloccati', etichetta: 'Lotti bloccati', formato: 'numero', totale: true },
    { chiave: 'chiusoIl', etichetta: 'Chiuso il', formato: 'data' },
    { chiave: 'durata', etichetta: 'Durata', formato: 'durata' },
  ],
  costi: [
    { chiave: 'prodottoIl', etichetta: 'Prodotto il', formato: 'data' },
    { chiave: 'codice', etichetta: 'Lotto', formato: 'testo' },
    { chiave: 'prodotto', etichetta: 'Prodotto', formato: 'testo' },
    { chiave: 'quantita', etichetta: 'Quantità', formato: 'numero' },
    { chiave: 'unita', etichetta: 'Unità', formato: 'testo' },
    {
      chiave: 'costoUnitario',
      etichetta: 'Costo per unità (€)',
      formato: 'euro',
      economica: true,
    },
    {
      chiave: 'costoTotale',
      etichetta: 'Costo del lotto (€)',
      formato: 'euro',
      economica: true,
      totale: true,
    },
  ],
};

/** Colonne visibili: senza quelle economiche per chi non vede l'anagrafica. */
export function colonneStatistica(tipo: TipoStatistica, economici: boolean): ColonnaStatistica[] {
  return COLONNE_STATISTICHE[tipo].filter((c) => economici || !c.economica);
}

/** Durata massima del periodo di un report (parametro tecnico, non normativo). */
export const GIORNI_MASSIMI_STATISTICHE = 366;

const giorni = (dal: string, al: string) =>
  Math.round((Date.parse(`${al}T00:00:00Z`) - Date.parse(`${dal}T00:00:00Z`)) / 86_400_000);

export const schemaFiltriStatistiche = z
  .object({ tipo: z.enum(TIPI_STATISTICHE), dal: z.iso.date(), al: z.iso.date() })
  .refine((f) => f.al >= f.dal, { message: 'La data finale precede quella iniziale', path: ['al'] })
  .refine((f) => giorni(f.dal, f.al) < GIORNI_MASSIMI_STATISTICHE, {
    message: `Il periodo può durare al massimo ${String(GIORNI_MASSIMI_STATISTICHE)} giorni`,
    path: ['al'],
  });
export type FiltriStatistiche = z.infer<typeof schemaFiltriStatistiche>;

const schemaCella = z.union([z.string(), z.number(), z.null()]);
export type CellaStatistica = z.infer<typeof schemaCella>;
export type RigaStatistica = Record<string, CellaStatistica>;

export const schemaStatistica = z
  .object({
    tipo: z.enum(TIPI_STATISTICHE),
    dal: z.iso.date(),
    al: z.iso.date(),
    colonne: z.array(
      z.object({
        chiave: z.string(),
        etichetta: z.string(),
        formato: z.enum(FORMATI_COLONNA_STATISTICA),
      }),
    ),
    righe: z.array(z.record(z.string(), schemaCella)),
    /** Somme delle colonne con il totale (le altre `null`); `null` senza righe. */
    totali: z.record(z.string(), schemaCella).nullable(),
    /** Valori economici incompleti: qualche lotto senza costo o quantità. */
    valoriIncompleti: z.boolean(),
  })
  .meta({ id: 'Statistica' });
export type Statistica = z.infer<typeof schemaStatistica>;

/** Totali delle colonne `totale` (somma esatta; gli euro ai centesimi). */
export function totaliStatistica(
  colonne: readonly ColonnaStatistica[],
  righe: readonly RigaStatistica[],
): RigaStatistica | null {
  if (righe.length === 0) return null;
  const t: RigaStatistica = {};
  for (const c of colonne) {
    if (!c.totale) {
      t[c.chiave] = null;
      continue;
    }
    let somma = new Decimal(0);
    let qualcuno = false;
    for (const r of righe) {
      const v = r[c.chiave];
      if (typeof v === 'number') {
        somma = somma.plus(v);
        qualcuno = true;
      }
    }
    t[c.chiave] = qualcuno
      ? somma.toDecimalPlaces(c.formato === 'euro' ? 2 : 3, Decimal.ROUND_HALF_UP).toNumber()
      : null;
  }
  return t;
}

/** Valore in euro di una quantità al costo d'acquisto del lotto; `null` se non calcolabile. */
export function valoreAlCostoLotto(
  quantita: number | null,
  unita: string | null,
  costo: { costoUnitario: number; unita: string } | null,
): Decimal | null {
  if (quantita === null || !costo) return null;
  const q = convertiQuantita(quantita, unita ?? costo.unita, costo.unita);
  return q ? q.times(costo.costoUnitario) : null;
}

export interface VoceValoreLotto {
  chiave: string;
  quantita: number | null;
  unita: string | null;
  costo: { costoUnitario: number; unita: string } | null;
}

/**
 * Somma dei valori per chiave (es. materia o fornitore), ai centesimi. Una chiave con qualche
 * voce non valorizzabile ha comunque la somma di quelle note e `incompleto`.
 */
export function sommaValoriLotti(voci: readonly VoceValoreLotto[]): {
  valori: Map<string, number | null>;
  incompleto: boolean;
} {
  const somme = new Map<string, Decimal | null>();
  let incompleto = false;
  for (const v of voci) {
    const valore = valoreAlCostoLotto(v.quantita, v.unita, v.costo);
    if (!valore) incompleto = true;
    const prima = somme.get(v.chiave) ?? null;
    somme.set(v.chiave, valore ? (prima ?? new Decimal(0)).plus(valore) : prima);
  }
  const valori = new Map<string, number | null>();
  for (const [k, d] of somme) {
    valori.set(k, d ? d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber() : null);
  }
  return { valori, incompleto };
}

/** Somma esatta di quantità (ai millesimi). */
export function sommaQuantitaMillesimi(valori: readonly number[]): number {
  return valori
    .reduce((s, v) => s.plus(v), new Decimal(0))
    .toDecimalPlaces(3, Decimal.ROUND_HALF_UP)
    .toNumber();
}

export const PERIODI_RAPIDI_STATISTICHE = [
  'oggi',
  'settimana',
  'trentaGiorni',
  'mese',
  'meseScorso',
  'anno',
] as const;
export type PeriodoRapidoStatistiche = (typeof PERIODI_RAPIDI_STATISTICHE)[number];

const iso = (a: number, m: number, g: number) =>
  new Date(Date.UTC(a, m, g)).toISOString().slice(0, 10);

/**
 * Periodo rapido rispetto a `oggi` (AAAA-MM-GG): oggi, ultimi 7 giorni, ultimi 30 giorni, mese
 * corrente, mese scorso, anno corrente (fino a oggi).
 */
export function periodoRapidoStatistiche(
  p: PeriodoRapidoStatistiche,
  oggi: string,
): { dal: string; al: string } {
  const [a, m, g] = oggi.split('-').map(Number) as [number, number, number];
  switch (p) {
    case 'oggi':
      return { dal: oggi, al: oggi };
    case 'settimana':
      return { dal: iso(a, m - 1, g - 6), al: oggi };
    case 'trentaGiorni':
      return { dal: iso(a, m - 1, g - 29), al: oggi };
    case 'mese':
      return { dal: iso(a, m - 1, 1), al: oggi };
    case 'meseScorso':
      return { dal: iso(a, m - 2, 1), al: iso(a, m - 1, 0) };
    case 'anno':
      return { dal: iso(a, 0, 1), al: oggi };
  }
}

/** Testi dei valori delle righe (tipo di lotto e di richiamo, fornitore mancante). */
export const VOCI_STATISTICHE = {
  materia: 'Materia prima',
  prodotto: 'Prodotto',
  simulazione: 'Simulazione',
  ritiro: 'Ritiro',
  richiamo: 'Richiamo',
  senzaFornitore: 'Senza fornitore',
} as const;
