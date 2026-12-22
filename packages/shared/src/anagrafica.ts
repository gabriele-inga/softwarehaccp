/**
 * Anagrafica azienda (F-017): schemi e controlli **formali** di Partita IVA e codice fiscale
 * (cifra/carattere di controllo). Nessuna verifica su archivi esterni.
 */
import { z } from 'zod';

/** Partita IVA italiana: 11 cifre con cifra di controllo (algoritmo di Luhn). */
export function partitaIvaValida(valore: string): boolean {
  if (!/^\d{11}$/.test(valore)) return false;
  let somma = 0;
  for (let i = 0; i < 11; i++) {
    let c = Number(valore[i]);
    if (i % 2 === 1) {
      c *= 2;
      if (c > 9) c -= 9;
    }
    somma += c;
  }
  return somma % 10 === 0;
}

const DISPARI: Record<string, number> = Object.fromEntries(
  [
    1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23,
  ].map((v, i) => [String.fromCharCode(65 + i), v]),
);
const CIFRE_DISPARI = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21];

/**
 * Codice fiscale: 16 caratteri di una persona fisica (con carattere di controllo, omocodie
 * comprese) oppure 11 cifre di un soggetto diverso (stesso controllo della Partita IVA).
 */
export function codiceFiscaleValido(valore: string): boolean {
  const cf = valore.toUpperCase();
  if (/^\d{11}$/.test(cf)) return partitaIvaValida(cf);
  if (
    !/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(
      cf,
    )
  ) {
    return false;
  }
  let somma = 0;
  for (let i = 0; i < 15; i++) {
    const c = cf.charAt(i);
    const cifra = c >= '0' && c <= '9';
    if (i % 2 === 0) somma += cifra ? (CIFRE_DISPARI[Number(c)] ?? 0) : (DISPARI[c] ?? 0);
    else somma += cifra ? Number(c) : c.charCodeAt(0) - 65;
  }
  return String.fromCharCode(65 + (somma % 26)) === cf.charAt(15);
}

const facoltativo = (schema: z.ZodString) =>
  z
    .string()
    .trim()
    .transform((v) => (v === '' ? null : v))
    .pipe(schema.nullable())
    .nullable()
    .optional();

const campiAzienda = {
  ragioneSociale: z
    .string()
    .trim()
    .min(1, { error: 'Campo obbligatorio' })
    .max(200, { error: 'Al massimo 200 caratteri' }),
  // F-404 (collaudo B-38): con 11 cifre il problema è la cifra di controllo, non la lunghezza.
  piva: facoltativo(
    z
      .string()
      .refine((v) => /^\d{11}$/.test(v), {
        error: 'La Partita IVA è fatta di 11 cifre',
        abort: true,
      })
      .refine(partitaIvaValida, { error: 'Partita IVA non valida: controlla le cifre' }),
  ),
  codiceFiscale: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => (v === '' ? null : v))
    .pipe(z.string().refine(codiceFiscaleValido, { error: 'Codice fiscale non valido' }).nullable())
    .nullable()
    .optional(),
  tipologiaAttivita: facoltativo(z.string().max(100, { error: 'Al massimo 100 caratteri' })),
};

/** `POST /tenant`: creazione di un'azienda (chi la crea diventa Amministratore). */
export const schemaNuovaAzienda = z.object(campiAzienda);
export type DatiNuovaAzienda = z.input<typeof schemaNuovaAzienda>;

/** `PATCH /t/:t/azienda`: solo i campi da cambiare; `logoFileId` null toglie il logo. */
export const schemaModificaAzienda = z
  .object({ ...campiAzienda, logoFileId: z.uuid().nullable().optional() })
  .partial();
export type DatiModificaAzienda = z.input<typeof schemaModificaAzienda>;

export const schemaAzienda = z
  .object({
    id: z.uuid(),
    ragioneSociale: z.string(),
    piva: z.string().nullable(),
    codiceFiscale: z.string().nullable(),
    tipologiaAttivita: z.string().nullable(),
    logoFileId: z.uuid().nullable(),
    stato: z.enum(['prova', 'attivo', 'sospeso', 'disdetto']),
  })
  .meta({ id: 'Azienda' });
export type Azienda = z.infer<typeof schemaAzienda>;
