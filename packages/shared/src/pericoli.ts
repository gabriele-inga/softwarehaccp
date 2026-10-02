/**
 * Analisi dei pericoli (F-062): matrice del rischio configurata dal consulente (Q-003: assi,
 * livelli, operazione, soglie; nessun valore predefinito) e pericoli per fase. Il sistema
 * mostra solo il valore della matrice: **non** classifica CCP/CP.
 */
import { z } from 'zod';

export const CATEGORIE_PERICOLO = ['biologico', 'chimico', 'fisico', 'allergene', 'altro'] as const;
export const COLORI_SOGLIA = ['verde', 'giallo', 'arancione', 'rosso'] as const;

const chiave = z.string().regex(/^[a-z][a-z0-9_]{0,29}$/, { error: 'Chiave non valida' });

const schemaAsse = z.object({
  chiave,
  etichetta: z.string().trim().min(1).max(60),
  livelli: z
    .array(
      z.object({
        valore: z.number().int().min(0).max(100),
        etichetta: z.string().trim().min(1).max(60),
      }),
    )
    .min(2, { error: 'Servono almeno 2 livelli' })
    .max(10)
    .refine((l) => new Set(l.map((x) => x.valore)).size === l.length, {
      error: 'Valori dei livelli ripetuti',
    }),
});

export const schemaMatriceRischio = z
  .object({
    nome: z.string().trim().min(1).max(120),
    assi: z
      .array(schemaAsse)
      .min(1)
      .max(3)
      .refine((a) => new Set(a.map((x) => x.chiave)).size === a.length, {
        error: 'Chiavi degli assi ripetute',
      }),
    operazione: z.enum(['prodotto', 'somma']),
    /** Da un punteggio minimo (compreso) in su; si applica la soglia più alta raggiunta. */
    soglie: z
      .array(
        z.object({
          da: z.number().int().min(0).max(1_000_000),
          etichetta: z.string().trim().min(1).max(60),
          colore: z.enum(COLORI_SOGLIA),
        }),
      )
      .min(1)
      .max(10)
      .refine((s) => new Set(s.map((x) => x.da)).size === s.length, {
        error: 'Soglie con lo stesso punteggio',
      }),
  })
  .meta({ id: 'MatriceRischio' });
export type MatriceRischio = z.infer<typeof schemaMatriceRischio>;
export const schemaMatriceSalvata = z.object({ matrice: schemaMatriceRischio.nullable() });

export type Valutazione = Record<string, number>;

export interface EsitoMatrice {
  punteggio: number;
  soglia: { etichetta: string; colore: (typeof COLORI_SOGLIA)[number] } | null;
}

/**
 * Valore della matrice: prodotto o somma dei livelli scelti per ogni asse, con la soglia più
 * alta raggiunta. `null` se manca un asse o un livello non esiste.
 */
export function valutaMatrice(m: MatriceRischio, v: Valutazione): EsitoMatrice | null {
  const valori: number[] = [];
  for (const asse of m.assi) {
    const x = v[asse.chiave];
    if (x === undefined || !asse.livelli.some((l) => l.valore === x)) return null;
    valori.push(x);
  }
  const punteggio =
    m.operazione === 'prodotto'
      ? valori.reduce((a, b) => a * b, 1)
      : valori.reduce((a, b) => a + b, 0);
  const raggiunte = [...m.soglie].sort((a, b) => b.da - a.da).find((s) => punteggio >= s.da);
  return {
    punteggio,
    soglia: raggiunte ? { etichetta: raggiunte.etichetta, colore: raggiunte.colore } : null,
  };
}

const testo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaDatiPericolo = z.object({
  faseId: z.uuid(),
  categoria: z.enum(CATEGORIE_PERICOLO),
  descrizione: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(1000),
  valutazione: z.record(z.string(), z.number().int()).optional(),
  significativo: z.boolean().optional(),
  misureControllo: testo(2000),
});
export type DatiPericolo = z.input<typeof schemaDatiPericolo>;

export const schemaPericolo = z
  .object({
    id: z.uuid(),
    faseId: z.uuid(),
    categoria: z.enum(CATEGORIE_PERICOLO),
    descrizione: z.string(),
    valutazione: z.record(z.string(), z.number().int()),
    /** Valore della matrice attuale; `null` senza matrice o valutazione incompleta. */
    esito: z
      .object({
        punteggio: z.number(),
        soglia: z.object({ etichetta: z.string(), colore: z.enum(COLORI_SOGLIA) }).nullable(),
      })
      .nullable(),
    significativo: z.boolean(),
    misureControllo: z.string().nullable(),
  })
  .meta({ id: 'Pericolo' });
export type Pericolo = z.infer<typeof schemaPericolo>;

/** F-063: tipi di punto critico, scelti dal consulente (nessuna classificazione automatica). */
export const TIPI_PUNTO_CRITICO = ['CCP', 'CP', 'altro'] as const;

export const schemaDatiPuntoCritico = z.object({
  faseId: z.uuid(),
  pericoloId: z.uuid().nullable().optional(),
  tipo: z.enum(TIPI_PUNTO_CRITICO),
  /** Stabile tra le versioni: collega i punti di controllo operativi. */
  codice: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(40),
  limitiCritici: testo(2000),
  monitoraggio: testo(2000),
  azioniCorrettive: testo(2000),
  verifiche: testo(2000),
  responsabile: testo(200),
});
export type DatiPuntoCritico = z.input<typeof schemaDatiPuntoCritico>;

export const schemaPuntoCritico = z
  .object({
    id: z.uuid(),
    faseId: z.uuid(),
    pericoloId: z.uuid().nullable(),
    tipo: z.enum(TIPI_PUNTO_CRITICO),
    codice: z.string(),
    limitiCritici: z.string().nullable(),
    monitoraggio: z.string().nullable(),
    azioniCorrettive: z.string().nullable(),
    verifiche: z.string().nullable(),
    responsabile: z.string().nullable(),
    /** Punti di controllo attivi con questo codice (visibili a chi chiede). */
    puntiCollegati: z.number().int(),
  })
  .meta({ id: 'PuntoCritico' });
export type PuntoCritico = z.infer<typeof schemaPuntoCritico>;
