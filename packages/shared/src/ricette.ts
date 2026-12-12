/**
 * Ricette e prodotti (F-142, esteso da F-300, corsia B): composizione con quantità e unità,
 * semilavorati annidati, resa e porzione. Nessun valore precaricato: resa, porzione e
 * quantità le inserisce l'azienda.
 */
import { z } from 'zod';

const testo = (max: number) => z.string().trim().max(max);

export const TIPI_RICETTA = ['prodotto', 'semilavorato'] as const;
export type TipoRicetta = (typeof TIPI_RICETTA)[number];

/** Unità ammesse per le quantità della composizione (conversione `pz` → peso: F-301/F-302). */
export const UNITA_INGREDIENTE = ['g', 'kg', 'ml', 'l', 'pz'] as const;
export type UnitaIngrediente = (typeof UNITA_INGREDIENTE)[number];

/**
 * Massimo di ricette in una catena di semilavorati (prodotto → semilavorato → …). Limite
 * tecnico contro alberi patologici, non un valore normativo.
 */
export const LIVELLI_MAX_RICETTA = 10;

/** Righe massime nella composizione di una ricetta. */
export const RIGHE_MAX_COMPOSIZIONE = 50;

const campiCalcolo = {
  tipo: z.enum(TIPI_RICETTA).optional(),
  /** Peso finale / peso degli ingredienti × 100 (es. 85 = cala del 15% in cottura). */
  resaPercentuale: z.number().positive().max(1000).nullable().optional(),
  pesoPorzioneG: z.number().positive().max(1_000_000).nullable().optional(),
  porzioniPerRicetta: z.number().int().positive().max(100_000).nullable().optional(),
};

/** F-142/F-300: dati di una ricetta. `ingredienti` (solo materie prime) resta per compatibilità. */
export const schemaDatiRicetta = z.object({
  nome: testo(80).min(1, { error: 'Campo obbligatorio' }),
  ingredienti: z.array(z.uuid()).max(RIGHE_MAX_COMPOSIZIONE).optional(),
  note: testo(500).nullable().optional(),
  ...campiCalcolo,
});
export type DatiRicetta = z.input<typeof schemaDatiRicetta>;
export const schemaModificaRicetta = schemaDatiRicetta
  .partial()
  .extend({ attiva: z.boolean().optional() });
export type ModificaRicetta = z.input<typeof schemaModificaRicetta>;

export const schemaRicetta = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    /** Materie prime dirette in ordine (per proporle nelle preparazioni, F-142). */
    ingredienti: z.array(z.uuid()),
    note: z.string().nullable(),
    attiva: z.boolean(),
    // F-300: default per i client e le prove scritti prima dei campi nuovi (F-142).
    tipo: z.enum(TIPI_RICETTA).default('prodotto'),
    resaPercentuale: z.number().nullable().default(null),
    pesoPorzioneG: z.number().nullable().default(null),
    porzioniPerRicetta: z.number().int().nullable().default(null),
  })
  .meta({ id: 'Ricetta' });
export type Ricetta = z.infer<typeof schemaRicetta>;
export const schemaElencoRicette = z.object({ ricette: z.array(schemaRicetta) });

const quantitaRiga = {
  quantita: z.number().positive().max(1_000_000),
  unita: z.enum(UNITA_INGREDIENTE),
};

/** F-300: una riga della composizione: una materia prima oppure un'altra ricetta. */
export const schemaRigaComposizione = z.union([
  z.object({ materiaPrimaId: z.uuid(), ...quantitaRiga }),
  z.object({ sottoRicettaId: z.uuid(), ...quantitaRiga }),
]);
export type RigaComposizione = z.infer<typeof schemaRigaComposizione>;

export const schemaDatiComposizione = z.object({
  righe: z.array(schemaRigaComposizione).max(RIGHE_MAX_COMPOSIZIONE),
});
export type DatiComposizione = z.input<typeof schemaDatiComposizione>;

export const schemaIngredienteRicetta = z
  .object({
    posizione: z.number().int(),
    materiaPrimaId: z.uuid().nullable(),
    sottoRicettaId: z.uuid().nullable(),
    nome: z.string(),
    quantita: z.number(),
    unita: z.enum(UNITA_INGREDIENTE),
  })
  .meta({ id: 'IngredienteRicetta' });
export type IngredienteRicetta = z.infer<typeof schemaIngredienteRicetta>;

export const schemaDettaglioRicetta = schemaRicetta
  .extend({
    composizione: z.array(schemaIngredienteRicetta),
    /** Ricette attive che usano questa come semilavorato. */
    usataIn: z.array(z.object({ id: z.uuid(), nome: z.string() })),
  })
  .meta({ id: 'DettaglioRicetta' });
export type DettaglioRicetta = z.infer<typeof schemaDettaglioRicetta>;

/**
 * F-300: esplosione dell'albero in ordine di visita (profondità prima). `livello` 1 = righe
 * della ricetta richiesta; `padreId` è la ricetta che contiene la riga. Quantità come scritte
 * nella composizione (la proporzione sui pesi è di F-302).
 */
export const schemaAlberoRicetta = z
  .object({
    ricetta: schemaRicetta,
    righe: z.array(
      schemaIngredienteRicetta.extend({ livello: z.number().int(), padreId: z.uuid() }),
    ),
  })
  .meta({ id: 'AlberoRicetta' });
export type AlberoRicetta = z.infer<typeof schemaAlberoRicetta>;

/** Grafo ricetta → sotto-ricette usate direttamente. */
export type GrafoRicette = ReadonlyMap<string, readonly string[]>;

/**
 * F-300: se dare a `ricettaId` i figli `nuoviFigli` crea un ciclo, restituisce il percorso
 * (`[ricettaId, …, ricettaId]`), altrimenti `null`. Il grafo di partenza è aciclico (le
 * scritture passano tutte da qui), quindi un ciclo nuovo passa per forza da `ricettaId`.
 */
export function trovaCiclo(
  grafo: GrafoRicette,
  ricettaId: string,
  nuoviFigli: readonly string[],
): string[] | null {
  const figliDi = (id: string) => (id === ricettaId ? nuoviFigli : (grafo.get(id) ?? []));
  const visitati = new Set<string>();
  const cerca = (id: string, percorso: string[]): string[] | null => {
    if (id === ricettaId) return [...percorso, id];
    if (visitati.has(id)) return null;
    visitati.add(id);
    for (const f of figliDi(id)) {
      const trovato = cerca(f, [...percorso, id]);
      if (trovato) return trovato;
    }
    return null;
  };
  for (const f of nuoviFigli) {
    const trovato = cerca(f, [ricettaId]);
    if (trovato) return trovato;
  }
  return null;
}

/**
 * F-300: ricette nella catena più lunga che passa per `ricettaId` con i figli `nuoviFigli`
 * (antenati + lei + discendenti). Da chiamare solo su un grafo senza cicli.
 */
export function livelliCatena(
  grafo: GrafoRicette,
  ricettaId: string,
  nuoviFigli: readonly string[],
): number {
  const figliDi = (id: string) => (id === ricettaId ? nuoviFigli : (grafo.get(id) ?? []));
  const genitori = new Map<string, string[]>();
  for (const [padre, figli] of grafo) {
    if (padre === ricettaId) continue;
    for (const f of figli) genitori.set(f, [...(genitori.get(f) ?? []), padre]);
  }
  const sotto = new Map<string, number>();
  const altezza = (id: string): number => {
    const noto = sotto.get(id);
    if (noto !== undefined) return noto;
    const h = 1 + Math.max(0, ...figliDi(id).map(altezza));
    sotto.set(id, h);
    return h;
  };
  const sopra = new Map<string, number>();
  const antenati = (id: string): number => {
    const noto = sopra.get(id);
    if (noto !== undefined) return noto;
    const a = Math.max(0, ...(genitori.get(id) ?? []).map((g) => 1 + antenati(g)));
    sopra.set(id, a);
    return a;
  };
  return antenati(ricettaId) + altezza(ricettaId);
}
