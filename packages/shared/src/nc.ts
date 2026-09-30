/**
 * Non conformità (F-050…F-052). Gravità definite dall'azienda (Q-019): nessun elenco imposto,
 * solo nome, ordine e colore (giallo/rosso, sempre accompagnato da testo e simbolo in UI).
 */
import { z } from 'zod';

export const COLORI_GRAVITA = ['giallo', 'rosso'] as const;
export type ColoreGravita = (typeof COLORI_GRAVITA)[number];

export const schemaGravita = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    ordine: z.number().int(),
    colore: z.enum(COLORI_GRAVITA),
  })
  .meta({ id: 'GravitaNc' });
export type Gravita = z.infer<typeof schemaGravita>;

export const schemaElencoGravita = z.object({ gravita: z.array(schemaGravita) });

/** Elenco completo in ordine: voci con `id` aggiornate, nuove inserite, assenti disattivate. */
export const schemaModificaGravita = z.object({
  gravita: z
    .array(
      z.object({
        id: z.uuid().optional(),
        nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(40),
        colore: z.enum(COLORI_GRAVITA),
      }),
    )
    .max(10)
    .refine((v) => new Set(v.map((g) => g.nome.toLowerCase())).size === v.length, {
      error: 'Nomi ripetuti',
    })
    .refine(
      (v) => new Set(v.flatMap((g) => (g.id ? [g.id] : []))).size === v.filter((g) => g.id).length,
      {
        error: 'Voci ripetute',
      },
    ),
});
export type ModificaGravita = z.input<typeof schemaModificaGravita>;
