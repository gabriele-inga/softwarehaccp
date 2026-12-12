/**
 * Allergeni delle ricette (F-303, corsia B): propagazione dalle materie prime (F-301) attraverso
 * i semilavorati annidati (F-300), tracce, ingredienti con l'allergene evidenziato (art. 21
 * Reg. UE 1169/2011) e matrice per banco o ristorazione (art. 44). Funzioni pure.
 * Fonte: docs/ricerche/F-301-allergeni-nutrienti.md
 */
import { z } from 'zod';
import { CODICI_ALLERGENI, type CodiceAllergene } from './dati-normativi/allergeni-ue.js';
import { ordinaAllergeni, schemaNutrienti, type RiferimentoNutrienti } from './materie-prime.js';
import type { MateriaPerCalcolo, RicettaPerCalcolo } from './nutrizione.js';
import { LIVELLI_MAX_RICETTA, TIPI_RICETTA, type UnitaIngrediente } from './ricette.js';

export interface MateriaAllergeni {
  nome: string;
  /** `null` = non indicati nella scheda (dato mancante). */
  allergeni: readonly CodiceAllergene[] | null;
  tracce: readonly CodiceAllergene[] | null;
}

export interface RicettaAllergeni {
  nome: string;
  righe: readonly { materiaPrimaId: string | null; sottoRicettaId: string | null }[];
}

const codici = z.array(z.enum(CODICI_ALLERGENI));

export const schemaAllergeniRicetta = z
  .object({
    /** Allergeni presenti (unione su tutto l'albero), in ordine di Allegato II. */
    contiene: codici,
    /** Possibili tracce, esclusi gli allergeni già presenti. */
    tracce: codici,
    /** Materie prime dell'albero con allergeni non indicati: il risultato è incompleto. */
    nonIndicati: z.array(z.string()),
    completo: z.boolean(),
    /** Materie prime in ordine di visita, con i semilavorati attraversati. */
    ingredienti: z.array(
      z.object({
        nome: z.string(),
        via: z.array(z.string()),
        allergeni: codici.nullable(),
        tracce: codici.nullable(),
      }),
    ),
  })
  .meta({ id: 'AllergeniRicetta' });
export type AllergeniRicetta = z.infer<typeof schemaAllergeniRicetta>;

export const schemaRigaMatriceAllergeni = z.object({
  ricettaId: z.uuid(),
  nome: z.string(),
  tipo: z.enum(TIPI_RICETTA),
  contiene: codici,
  tracce: codici,
  completo: z.boolean(),
});
export const schemaMatriceAllergeni = z
  .object({ righe: z.array(schemaRigaMatriceAllergeni) })
  .meta({ id: 'MatriceAllergeni' });
export type MatriceAllergeni = z.infer<typeof schemaMatriceAllergeni>;

/** Allergeni e tracce della ricetta `id`, propagati dai semilavorati. */
export function allergeniRicetta(
  id: string,
  ricette: ReadonlyMap<string, RicettaAllergeni>,
  materie: ReadonlyMap<string, MateriaAllergeni>,
): AllergeniRicetta {
  const contiene = new Set<CodiceAllergene>();
  const tracce = new Set<CodiceAllergene>();
  const nonIndicati = new Set<string>();
  const ingredienti: AllergeniRicetta['ingredienti'] = [];
  let completo = ricette.has(id);

  const visita = (rid: string, via: readonly string[], percorso: readonly string[]) => {
    const r = ricette.get(rid);
    if (!r) {
      completo = false;
      return;
    }
    // Senza composizione non si può dire che non ci siano allergeni (F-103).
    if (r.righe.length === 0) completo = false;
    for (const riga of r.righe) {
      if (riga.materiaPrimaId !== null) {
        const m = materie.get(riga.materiaPrimaId);
        if (!m) {
          completo = false;
          continue;
        }
        if (m.allergeni === null) {
          nonIndicati.add(m.nome);
          completo = false;
        }
        for (const a of m.allergeni ?? []) contiene.add(a);
        for (const t of m.tracce ?? []) tracce.add(t);
        ingredienti.push({
          nome: m.nome,
          via: [...via],
          allergeni: m.allergeni ? ordinaAllergeni(m.allergeni) : null,
          tracce: m.tracce ? ordinaAllergeni(m.tracce) : null,
        });
      } else if (riga.sottoRicettaId !== null) {
        const s = riga.sottoRicettaId;
        // Cicli e catene oltre il limite tecnico: risultato incompleto (l'api li impedisce).
        if (percorso.includes(s) || percorso.length >= LIVELLI_MAX_RICETTA) {
          completo = false;
          continue;
        }
        visita(s, [...via, ricette.get(s)?.nome ?? ''], [...percorso, s]);
      }
    }
  };
  visita(id, [], [id]);
  const presenti = ordinaAllergeni([...contiene]);
  return {
    contiene: presenti,
    tracce: ordinaAllergeni([...tracce].filter((t) => !contiene.has(t))),
    nonIndicati: [...nonIndicati].sort((a, b) => a.localeCompare(b, 'it')),
    completo,
    ingredienti,
  };
}

/** Dati grezzi del grafo delle ricette di un'azienda (lettura dal DB). */
export interface DatiGrafoRicette {
  ricette: readonly {
    id: string;
    nome: string;
    tipo: string;
    attiva: boolean;
    resaPercentuale: number | null;
    pesoPorzioneG: number | null;
    porzioniPerRicetta: number | null;
  }[];
  righe: readonly {
    ricettaId: string;
    materiaPrimaId: string | null;
    sottoRicettaId: string | null;
    quantita: number;
    unita: string;
  }[];
  materie: readonly {
    id: string;
    nome: string;
    scheda: {
      nutrienti: unknown;
      riferimentoNutrienti: string;
      allergeni: readonly string[] | null;
      tracce: readonly string[] | null;
      pesoUnitarioG: number | null;
      densitaGMl: number | null;
    } | null;
  }[];
}

const allergeniNoti = (v: readonly string[] | null) =>
  v === null
    ? null
    : ordinaAllergeni(
        v.filter((x): x is CodiceAllergene => CODICI_ALLERGENI.includes(x as CodiceAllergene)),
      );

/** Mappe pronte per `calcolaNutrizione` e `allergeniRicetta` (righe in ordine di posizione). */
export function costruisciGrafo(d: DatiGrafoRicette) {
  const ricette = new Map<string, RicettaPerCalcolo & RicettaAllergeni>();
  for (const r of d.ricette)
    ricette.set(r.id, {
      nome: r.nome,
      resaPercentuale: r.resaPercentuale,
      pesoPorzioneG: r.pesoPorzioneG,
      porzioniPerRicetta: r.porzioniPerRicetta,
      righe: d.righe
        .filter((x) => x.ricettaId === r.id)
        .map((x) => ({
          materiaPrimaId: x.materiaPrimaId,
          sottoRicettaId: x.sottoRicettaId,
          quantita: x.quantita,
          unita: x.unita as UnitaIngrediente,
        })),
    });
  const materie = new Map<string, MateriaPerCalcolo & MateriaAllergeni>();
  for (const m of d.materie) {
    const n = schemaNutrienti.safeParse(m.scheda?.nutrienti);
    materie.set(m.id, {
      nome: m.nome,
      nutrienti: n.success ? n.data : {},
      riferimentoNutrienti: (m.scheda?.riferimentoNutrienti === '100ml'
        ? '100ml'
        : '100g') satisfies RiferimentoNutrienti,
      pesoUnitarioG: m.scheda?.pesoUnitarioG ?? null,
      densitaGMl: m.scheda?.densitaGMl ?? null,
      allergeni: allergeniNoti(m.scheda?.allergeni ?? null),
      tracce: allergeniNoti(m.scheda?.tracce ?? null),
    });
  }
  return { ricette, materie };
}

/** Matrice allergeni delle ricette indicate (in ordine di nome). */
export function matriceAllergeni(
  d: DatiGrafoRicette,
  solo: (r: DatiGrafoRicette['ricette'][number]) => boolean,
): MatriceAllergeni {
  const g = costruisciGrafo(d);
  return {
    righe: d.ricette
      .filter(solo)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
      .map((r) => {
        const a = allergeniRicetta(r.id, g.ricette, g.materie);
        return {
          ricettaId: r.id,
          nome: r.nome,
          tipo: r.tipo === 'semilavorato' ? 'semilavorato' : 'prodotto',
          contiene: a.contiene,
          tracce: a.tracce,
          completo: a.completo,
        };
      }),
  };
}
