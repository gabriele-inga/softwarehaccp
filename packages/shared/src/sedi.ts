/** Sedi e locali (F-018): schemi condivisi tra api e web. */
import { z } from 'zod';

const testo = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Al massimo ${String(max)} caratteri` })
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

const nome = z
  .string()
  .trim()
  .min(1, { error: 'Campo obbligatorio' })
  .max(120, { error: 'Al massimo 120 caratteri' });

export const schemaDatiSede = z.object({
  nome,
  indirizzo: testo(200),
  comune: testo(100),
  provincia: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === '' ? null : v))
    .pipe(
      z
        .string()
        .regex(/^[A-Z]{2}$/, { error: 'Sigla di 2 lettere' })
        .nullable(),
    )
    .nullable()
    .optional(),
  cap: z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .pipe(
      z
        .string()
        .regex(/^\d{5}$/, { error: 'CAP di 5 cifre' })
        .nullable(),
    )
    .nullable()
    .optional(),
  /** Numero di registrazione/riconoscimento dello stabilimento, come fornito dall'azienda. */
  numeroRegistrazione: testo(60),
  telefono: testo(30),
});
export type DatiSede = z.input<typeof schemaDatiSede>;
export const schemaModificaSede = schemaDatiSede.partial();

export const schemaSede = z
  .object({
    id: z.uuid(),
    nome: z.string(),
    indirizzo: z.string().nullable(),
    comune: z.string().nullable(),
    provincia: z.string().nullable(),
    cap: z.string().nullable(),
    numeroRegistrazione: z.string().nullable(),
    telefono: z.string().nullable(),
    archiviata: z.boolean(),
  })
  .meta({ id: 'Sede' });
export type Sede = z.infer<typeof schemaSede>;

export const schemaElencoSedi = z.object({ sedi: z.array(schemaSede) });

export const schemaDatiLocale = z.object({ nome });
export const schemaModificaLocale = z.object({
  nome: nome.optional(),
  archiviato: z.boolean().optional(),
});
export const schemaOrdineLocali = z.object({ ids: z.array(z.uuid()).max(500) });

export const schemaLocale = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    nome: z.string(),
    ordine: z.number().int(),
    archiviato: z.boolean(),
  })
  .meta({ id: 'Locale' });
export type Locale = z.infer<typeof schemaLocale>;
export const schemaElencoLocali = z.object({ locali: z.array(schemaLocale) });

export const schemaParametriSede = z.object({ tenantId: z.uuid(), sedeId: z.uuid() });
export const schemaParametriLocale = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  localeId: z.uuid(),
});
