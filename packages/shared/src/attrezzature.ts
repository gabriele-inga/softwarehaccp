/** Attrezzature di sede (F-047): scheda con QR proprio, collegabili ai punti di controllo. */
import { z } from 'zod';
import { schemaIntervento, schemaPianoManutenzione } from './manutenzioni.js';

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaDatiAttrezzatura = z.object({
  nome: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  localeId: z.uuid().nullable().optional(),
  tipo: facoltativo(80),
  marcaModello: facoltativo(120),
  matricola: facoltativo(80),
});
export type DatiAttrezzatura = z.input<typeof schemaDatiAttrezzatura>;

export const schemaModificaAttrezzatura = schemaDatiAttrezzatura
  .partial()
  .extend({ attiva: z.boolean().optional() });
export type ModificaAttrezzatura = z.input<typeof schemaModificaAttrezzatura>;

export const schemaAttrezzatura = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid(),
    localeId: z.uuid().nullable(),
    nome: z.string(),
    tipo: z.string().nullable(),
    marcaModello: z.string().nullable(),
    matricola: z.string().nullable(),
    attiva: z.boolean(),
  })
  .meta({ id: 'Attrezzatura' });
export type Attrezzatura = z.infer<typeof schemaAttrezzatura>;

export const schemaElencoAttrezzature = z.object({ attrezzature: z.array(schemaAttrezzatura) });

/** Scheda: punti collegati, piani di manutenzione e storico degli interventi (F-048). */
export const schemaSchedaAttrezzatura = schemaAttrezzatura
  .extend({
    punti: z.array(z.object({ id: z.uuid(), nome: z.string(), attivo: z.boolean() })),
    piani: z.array(schemaPianoManutenzione),
    interventi: z.array(schemaIntervento),
  })
  .meta({ id: 'SchedaAttrezzatura' });
export type SchedaAttrezzatura = z.infer<typeof schemaSchedaAttrezzatura>;

export const schemaParametriAttrezzatura = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  attrezzaturaId: z.uuid(),
});

// ── F-281: CSV delle attrezzature (stesse colonne in export e in import) ──

/** «Locale» è il nome del locale della sede; «Attiva» esce nell'export ma non si importa. */
export const COLONNE_CSV_ATTREZZATURE = [
  { intestazione: 'Nome', campo: 'nome' },
  { intestazione: 'Locale', campo: 'locale' },
  { intestazione: 'Tipo', campo: 'tipo' },
  { intestazione: 'Marca e modello', campo: 'marcaModello' },
  { intestazione: 'Matricola', campo: 'matricola' },
  { intestazione: 'Attiva', campo: null },
] as const;

/** Riga del file: i dati dell'attrezzatura con il locale per nome (risolto dall'api). */
export const schemaAttrezzaturaCsv = schemaDatiAttrezzatura.omit({ localeId: true }).extend({
  locale: facoltativo(120),
});
