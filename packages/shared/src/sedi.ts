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

/** Minuti facoltativi (vuoto ⇒ nessun valore), fino a una settimana. */
const minuti = z
  .union([z.number(), z.string()])
  .transform((v) => (v === '' ? null : Number(v)))
  .pipe(z.number().int({ error: 'Numero intero di minuti' }).min(1).max(10080).nullable())
  .nullable()
  .optional();

/** F-148: giorni del periodo proposto in modalità ispezione. */
const giorni = z
  .union([z.number(), z.string()])
  .transform((v) => (v === '' ? null : Number(v)))
  .pipe(z.number().int({ error: 'Numero intero di giorni' }).min(1).max(730).nullable())
  .nullable()
  .optional();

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
  /**
   * F-030 (Q-007): minuti oltre i quali una registrazione è "inserimento tardivo" e richiede il
   * motivo. Nessun default: vuota ⇒ nessuna marcatura.
   */
  sogliaTardivaMinuti: minuti,
  /**
   * F-031 (Q-006): minuti dalla ricezione entro cui una registrazione si corregge senza
   * approvazione. Nessun default: vuota ⇒ ogni correzione richiede il flag `A`.
   */
  finestraCorrezioneMinuti: minuti,
  giorniIspezione: giorni,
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
    sogliaTardivaMinuti: z.number().int().nullable(),
    finestraCorrezioneMinuti: z.number().int().nullable(),
    giorniIspezione: z.number().int().nullable().default(null),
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
