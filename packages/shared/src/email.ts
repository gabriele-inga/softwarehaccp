import { z } from 'zod';

/** Coda del worker che invia le email transazionali (F-009). */
export const CODA_EMAIL = 'email';

/** Modelli di email disponibili. Ogni modello ha i propri parametri, validati dal worker. */
export const MODELLI_EMAIL = ['prova', 'allarme_audit'] as const;
export type ModelloEmail = (typeof MODELLI_EMAIL)[number];

/**
 * Dati del job di invio: solo identificativi (docs/05, schema `pgboss`). L'indirizzo del
 * destinatario si legge dal DB al momento dell'invio, mai salvato nella coda.
 */
export const schemaJobEmail = z.object({
  modello: z.enum(MODELLI_EMAIL),
  destinatario: z.discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('utente'), utenteId: z.uuid() }),
    // Operatore piattaforma: indirizzo dalla configurazione del worker (`OPERATORE_EMAIL`).
    z.object({ tipo: z.literal('operatore') }),
  ]),
  parametri: z.record(z.string(), z.string().max(500)).default({}),
});
export type JobEmail = z.input<typeof schemaJobEmail>;
