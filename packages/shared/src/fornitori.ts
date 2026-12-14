/**
 * Fornitori (F-038): anagrafica. La partita IVA è facoltativa e ha solo una validazione formale
 * (11 cifre e cifra di controllo). F-232: anagrafica ampliata (tipo, indirizzo, numero di
 * registrazione/riconoscimento con data di verifica, origine animale, trasporto) e stato di
 * qualifica facoltativo (vedi `qualifica-fornitori.ts`).
 */
import { z } from 'zod';
import { STATI_QUALIFICA } from './qualifica-fornitori.js';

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

/** F-232: chi trasporta la merce (nullo = non indicato). */
export const TRASPORTI_FORNITORE = ['proprio', 'vettore'] as const;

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
  // F-232: anagrafica ampliata (tutti facoltativi).
  tipo: facoltativo(80),
  indirizzo: facoltativo(300),
  stabilimento: facoltativo(300),
  numeroRegistrazione: facoltativo(80),
  numeroRiconoscimento: facoltativo(80),
  numeroVerificatoIl: z.iso.date().nullable().optional(),
  numeroVerificatoDove: facoltativo(300),
  origineAnimale: z.boolean().optional(),
  trasporto: z.enum(TRASPORTI_FORNITORE).nullable().optional(),
  temperaturaControllata: z.boolean().nullable().optional(),
  acquistoOccasionale: z.boolean().optional(),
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
    tipo: z.string().nullable(),
    indirizzo: z.string().nullable(),
    stabilimento: z.string().nullable(),
    numeroRegistrazione: z.string().nullable(),
    numeroRiconoscimento: z.string().nullable(),
    numeroVerificatoIl: z.iso.date().nullable(),
    numeroVerificatoDove: z.string().nullable(),
    origineAnimale: z.boolean(),
    trasporto: z.enum(TRASPORTI_FORNITORE).nullable(),
    temperaturaControllata: z.boolean().nullable(),
    acquistoOccasionale: z.boolean(),
    /** F-232: stato di qualifica (nullo se l'azienda non usa la qualifica). */
    statoQualifica: z.enum(STATI_QUALIFICA).nullable(),
    prossimaRivalutazioneIl: z.iso.date().nullable(),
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

/**
 * Valore di un campo `fornitore` in una registrazione: id e nome al momento della registrazione.
 * F-232: con la qualifica attiva e un fornitore sospeso o non qualificato, anche la fotografia
 * dello stato e la motivazione dell'accettazione (obbligatoria se l'azienda ha scelto il blocco).
 */
export const schemaValoreFornitore = z.strictObject({
  id: z.uuid(),
  nome: z.string().max(200),
  statoQualifica: z.enum(STATI_QUALIFICA).optional(),
  motivoQualifica: z.string().trim().min(1).max(500).optional(),
});
