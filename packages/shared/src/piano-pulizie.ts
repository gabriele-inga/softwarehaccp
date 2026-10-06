/**
 * Piano pulizie (F-041): voci per locale (superficie o attrezzatura, prodotto, metodo), ognuna
 * collegata a un punto di controllo dal template "pulizia". La frequenza la decide il consulente
 * sul punto: nessun valore predefinito.
 */
import { z } from 'zod';
import { schemaFrequenza } from './punti.js';

const facoltativo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** F-168: pulizia e sanificazione sono attività distinte, con registri distinti. */
export const ATTIVITA_PULIZIE = ['pulizia', 'sanificazione'] as const;
export type AttivitaPulizie = (typeof ATTIVITA_PULIZIE)[number];

export const schemaNuovaVocePulizie = z.object({
  /** Template del punto collegato: "pulizia" oppure "sanificazione". */
  attivita: z.enum(ATTIVITA_PULIZIE).default('pulizia'),
  superficie: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120),
  localeId: z.uuid().nullable().optional(),
  prodotto: facoltativo(200),
  metodo: facoltativo(1000),
  /** Facoltativa: senza, il punto resta da configurare. */
  frequenza: schemaFrequenza.nullable().optional(),
  /** La frequenza è un valore di esempio (dati demo), segnalato in compilazione. */
  valoriEsempio: z.boolean().optional(),
});
export type NuovaVocePulizie = z.input<typeof schemaNuovaVocePulizie>;

/** Modifica di una voce (F-155): solo i campi presenti cambiano; la frequenza resta sul punto. */
export const schemaModificaVocePulizie = z.object({
  superficie: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(120).optional(),
  localeId: z.uuid().nullable().optional(),
  prodotto: facoltativo(200),
  metodo: facoltativo(1000),
});
export type ModificaVocePulizie = z.input<typeof schemaModificaVocePulizie>;

export const schemaParametriVocePulizie = z.object({
  tenantId: z.uuid(),
  sedeId: z.uuid(),
  voceId: z.uuid(),
});

export const schemaVocePulizie = z
  .object({
    id: z.uuid(),
    attivita: z.enum(ATTIVITA_PULIZIE),
    superficie: z.string(),
    localeId: z.uuid().nullable(),
    locale: z.string().nullable(),
    prodotto: z.string().nullable(),
    metodo: z.string().nullable(),
    puntoId: z.uuid(),
    attivo: z.boolean(),
    configurato: z.boolean(),
  })
  .meta({ id: 'VocePulizie' });
export type VocePulizie = z.infer<typeof schemaVocePulizie>;

export const schemaPianoPulizie = z.object({ voci: z.array(schemaVocePulizie) });
