/** F-343: lettura dei dati in ingresso con zod. Chiavi sconosciute rifiutate, lunghezze massime (S-33). */
import { z } from 'zod';
import { ErroreValidazione } from './errori.js';

export function leggi<T>(schema: z.ZodType<T>, dato: unknown): T {
  const esito = schema.safeParse(dato);
  if (!esito.success) throw new ErroreValidazione();
  return esito.data;
}

/** Corpo vuoto (`{}`) delle modifiche senza dati. */
export const schemaVuoto = z.strictObject({});

export const schemaId = z.strictObject({ id: z.uuid() });

/** Giorno `AAAA-MM-GG` che esiste davvero, in un intervallo ragionevole. */
export const giorno = z.iso.date().refine((g) => g >= '2000-01-01' && g <= '2099-12-31');

export const codiceSeiCifre = z.string().regex(/^[0-9]{6}$/);
/** Come lo digita l'operatore, con spazi o trattini: lo normalizza il servizio. */
export const codiceRecuperoDigitato = z.string().min(1).max(64);
/** Password in ingresso dove non si valutano le regole (accesso, conferme). */
export const passwordDigitata = z.string().min(1).max(1024);
export const tokenAttivazione = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** Un codice a 6 cifre oppure un codice di recupero: mai tutti e due, mai nessuno. */
export const schemaSecondoPasso = z.union([
  z.strictObject({ codice: codiceSeiCifre }),
  z.strictObject({ codiceRecupero: codiceRecuperoDigitato }),
]);
