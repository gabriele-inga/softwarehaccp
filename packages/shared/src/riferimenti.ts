/**
 * Riferimenti normativi (F-065): catalogo del tenant **vuoto di default** (Q-001), compilato dal
 * consulente, e associazioni a sezioni del piano, fasi, CCP/CP e modelli di registro.
 */
import { z } from 'zod';

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const ENTITA_RIFERIBILI = [
  'piano_sezione',
  'fase_processo',
  'punto_critico',
  'modello_registro',
] as const;
export type EntitaRiferibile = (typeof ENTITA_RIFERIBILI)[number];

export const schemaDatiRiferimento = z.object({
  titolo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
  estremi: facoltativo(200),
  articolo: facoltativo(100),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || /^https?:\/\/\S+$/.test(v), { error: 'Indirizzo non valido' })
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  note: facoltativo(1000),
});
export type DatiRiferimento = z.input<typeof schemaDatiRiferimento>;
export const schemaModificaRiferimento = schemaDatiRiferimento.partial();

export const schemaRiferimento = z
  .object({
    id: z.uuid(),
    titolo: z.string(),
    estremi: z.string().nullable(),
    articolo: z.string().nullable(),
    url: z.string().nullable(),
    note: z.string().nullable(),
  })
  .meta({ id: 'RiferimentoNormativo' });
export type Riferimento = z.infer<typeof schemaRiferimento>;
export const schemaElencoRiferimenti = z.object({ riferimenti: z.array(schemaRiferimento) });

export const schemaEntitaRiferita = z.object({
  entitaTipo: z.enum(ENTITA_RIFERIBILI),
  entitaId: z.uuid(),
});
export const schemaCollegamenti = schemaEntitaRiferita.extend({
  riferimenti: z
    .array(z.uuid())
    .max(50)
    .refine((v) => new Set(v).size === v.length, { error: 'Riferimenti ripetuti' }),
});
export type Collegamenti = z.input<typeof schemaCollegamenti>;
