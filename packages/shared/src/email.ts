import { z } from 'zod';

/** Coda del worker che invia le email transazionali (F-009). */
export const CODA_EMAIL = 'email';

/** Modelli di email disponibili. Ogni modello ha i propri parametri, validati dal worker. */
export const MODELLI_EMAIL = [
  'prova',
  'allarme_audit',
  // F-091: backup fallito, assente da troppo o prova di ripristino fallita.
  'allarme_backup',
  // F-092: spazio su disco oltre la soglia.
  'allarme_disco',
  'verifica_email',
  'reset_password',
  // F-402 (B-13): qualcuno ha provato a registrarsi con l'indirizzo di un account esistente.
  'account_esistente',
  // F-236: codice monouso della verifica in due passaggi al login.
  'codice_accesso',
  'invito',
  // F-071: notifica immediata (solo titolo e link).
  'notifica',
] as const;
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
    // F-020: persona invitata (non ancora utente): l'indirizzo si legge dall'invito.
    z.object({ tipo: z.literal('invito'), tenantId: z.uuid(), invitoId: z.uuid() }),
  ]),
  // 2048: i token dei link (es. verifica email, JWT firmato) superano i 500 caratteri.
  parametri: z.record(z.string(), z.string().max(2048)).default({}),
});
export type JobEmail = z.input<typeof schemaJobEmail>;
