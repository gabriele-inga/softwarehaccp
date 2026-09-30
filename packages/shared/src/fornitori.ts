/**
 * Fornitori (F-038): anagrafica semplice. La partita IVA è facoltativa e ha solo una
 * validazione formale (11 cifre e cifra di controllo); nessuna qualifica dei fornitori (Q-012).
 */
import { z } from 'zod';

/** P.IVA italiana normalizzata (senza spazi né prefisso IT) o `null` se il formato non va. */
export function normalizzaPartitaIva(testo: string): string | null {
  const t = testo.replace(/\s/g, '').toUpperCase().replace(/^IT/, '');
  if (!/^\d{11}$/.test(t)) return null;
  let somma = 0;
  for (let i = 0; i < 10; i++) {
    let c = Number(t[i]);
    if (i % 2 === 1) {
      c *= 2;
      if (c > 9) c -= 9;
    }
    somma += c;
  }
  return (10 - (somma % 10)) % 10 === Number(t[10]) ? t : null;
}

const testo = (max: number) => z.string().trim().max(max);
const facoltativo = (max: number) =>
  testo(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const schemaContattiFornitore = z.object({
  referente: facoltativo(120),
  telefono: facoltativo(40),
  email: z
    .union([z.literal(''), z.email({ error: 'Email non valida' })])
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
});

export const schemaDatiFornitore = z.object({
  ragioneSociale: testo(200).min(1, { error: 'Campo obbligatorio' }),
  partitaIva: z
    .string()
    .trim()
    .max(20)
    .nullable()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = normalizzaPartitaIva(v);
      if (n === null) {
        ctx.addIssue({ code: 'custom', message: 'Partita IVA non valida' });
        return z.NEVER;
      }
      return n;
    }),
  categorie: z
    .array(testo(60).min(1))
    .max(20)
    .optional()
    .transform((v) => [...new Set(v ?? [])]),
  contatti: schemaContattiFornitore.optional(),
  note: facoltativo(2000),
  attivo: z.boolean().optional(),
});
export type DatiFornitore = z.input<typeof schemaDatiFornitore>;

export const schemaFornitore = z
  .object({
    id: z.uuid(),
    ragioneSociale: z.string(),
    partitaIva: z.string().nullable(),
    categorie: z.array(z.string()),
    contatti: z.object({
      referente: z.string().nullable(),
      telefono: z.string().nullable(),
      email: z.string().nullable(),
    }),
    note: z.string().nullable(),
    attivo: z.boolean(),
  })
  .meta({ id: 'Fornitore' });
export type Fornitore = z.infer<typeof schemaFornitore>;

export const schemaElencoFornitori = z.object({ fornitori: z.array(schemaFornitore) });

export const schemaFiltriFornitori = z.object({
  q: z.string().trim().max(100).optional(),
  /** Anche i disattivati (predefinito: solo gli attivi). */
  tutti: z.stringbool().optional(),
});
export type FiltriFornitori = z.input<typeof schemaFiltriFornitori>;

/** Valore di un campo `fornitore` in una registrazione: id e nome al momento della registrazione. */
export const schemaValoreFornitore = z.strictObject({ id: z.uuid(), nome: z.string().max(200) });
