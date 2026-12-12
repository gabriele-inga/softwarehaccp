/**
 * Profilo regionale (F-230, corsia B): Regione dell'azienda e requisiti formativi o adempimenti
 * regionali inseriti dall'azienda o dal consulente. Nessun requisito precaricato: gli esempi
 * della ricerca (`ESEMPI_REGIONALI`) si aggiungono a mano e vanno verificati sull'atto vigente.
 */
import { z } from 'zod';
import { STATI_SCADENZA } from './documenti.js';
import { CODICI_REGIONE } from './regioni.js';

export const TIPI_ADEMPIMENTO_REGIONALE = ['formazione', 'adempimento'] as const;
export type TipoAdempimentoRegionale = (typeof TIPI_ADEMPIMENTO_REGIONALE)[number];

const testo = (max: number) => z.string().trim().max(max);
const facoltativo = (max: number) =>
  testo(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaModificaProfiloRegionale = z.object({
  regione: z.enum(CODICI_REGIONE),
});

export const schemaDatiAdempimentoRegionale = z.object({
  tipo: z.enum(TIPI_ADEMPIMENTO_REGIONALE),
  titolo: testo(200).min(1, { error: 'Campo obbligatorio' }),
  descrizione: facoltativo(4000),
  link: z
    .union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Indirizzo non valido' })])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
  fonte: facoltativo(300),
  fileId: z.uuid().nullable().optional(),
  scadeIl: z.iso.date().nullable().optional(),
  preavvisoGiorni: z.number().int().min(1).max(365).nullable().optional(),
});
export type DatiAdempimentoRegionale = z.input<typeof schemaDatiAdempimentoRegionale>;

export const schemaModificaAdempimentoRegionale = schemaDatiAdempimentoRegionale
  .partial()
  .extend({ attivo: z.boolean().optional() });
export type ModificaAdempimentoRegionale = z.input<typeof schemaModificaAdempimentoRegionale>;

export const schemaAdempimentoRegionale = z
  .object({
    id: z.uuid(),
    tipo: z.enum(TIPI_ADEMPIMENTO_REGIONALE),
    titolo: z.string(),
    descrizione: z.string().nullable(),
    link: z.string().nullable(),
    fonte: z.string().nullable(),
    fileId: z.uuid().nullable(),
    scadeIl: z.iso.date().nullable(),
    preavvisoGiorni: z.number().int().nullable(),
    statoScadenza: z.enum(STATI_SCADENZA),
    attivo: z.boolean(),
  })
  .meta({ id: 'AdempimentoRegionale' });
export type AdempimentoRegionale = z.infer<typeof schemaAdempimentoRegionale>;

export const schemaProfiloRegionale = z
  .object({
    regione: z.enum(CODICI_REGIONE).nullable(),
    adempimenti: z.array(schemaAdempimentoRegionale),
  })
  .meta({ id: 'ProfiloRegionale' });
export type ProfiloRegionale = z.infer<typeof schemaProfiloRegionale>;

export const schemaFiltriProfiloRegionale = z.object({
  /** Anche gli adempimenti disattivati. */
  tutti: z.stringbool().optional(),
});
