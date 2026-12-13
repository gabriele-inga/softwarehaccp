/**
 * Riferimenti normativi (F-065): catalogo del tenant **vuoto di default** (Q-001), compilato dal
 * consulente, e associazioni a sezioni del piano, fasi, CCP/CP e modelli di registro.
 * F-105: data di ultima verifica per ogni riferimento e catalogo di piattaforma importabile
 * (`dati-normativi/riferimenti-catalogo.ts`).
 */
import { z } from 'zod';
import { AMBITI_CATALOGO } from './dati-normativi/riferimenti-catalogo.js';

export {
  AMBITI_CATALOGO,
  CATALOGO_RIFERIMENTI,
  type AmbitoCatalogo,
  type VoceCatalogoRiferimenti,
} from './dati-normativi/riferimenti-catalogo.js';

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
  /** F-105: data dell'ultima verifica di estremi e indirizzo (facoltativa). */
  verificatoIl: z
    .union([z.iso.date(), z.literal('')])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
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
    /** F-105: data dell'ultima verifica (AAAA-MM-GG). */
    verificatoIl: z.iso.date().nullable(),
    /** F-105: voce del catalogo di piattaforma da cui è stato importato, se c'è. */
    codiceCatalogo: z.string().nullable(),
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

/** F-105: voce del catalogo di piattaforma, con il riferimento del tenant che la importa. */
export const schemaVoceCatalogo = z
  .object({
    codice: z.string(),
    ambito: z.enum(AMBITI_CATALOGO),
    titolo: z.string(),
    estremi: z.string(),
    articolo: z.string().nullable(),
    url: z.string(),
    note: z.string().nullable(),
    verificatoIl: z.iso.date(),
    /** Riferimento del tenant già importato da questa voce, se c'è. */
    importatoId: z.uuid().nullable(),
  })
  .meta({ id: 'VoceCatalogoRiferimenti' });
export type VoceCatalogo = z.infer<typeof schemaVoceCatalogo>;
export const schemaCatalogoRiferimenti = z.object({ voci: z.array(schemaVoceCatalogo) });

export const schemaImportaCatalogo = z.object({
  codici: z
    .array(z.string().min(1).max(100))
    .min(1, { error: 'Scegli almeno una voce' })
    .max(100)
    .refine((v) => new Set(v).size === v.length, { error: 'Voci ripetute' }),
});
export type ImportaCatalogo = z.input<typeof schemaImportaCatalogo>;
export const schemaEsitoImportaCatalogo = z.object({
  importati: z.number().int(),
  giaPresenti: z.number().int(),
  riferimenti: z.array(schemaRiferimento),
});
