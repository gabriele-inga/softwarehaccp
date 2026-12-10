import { z } from 'zod';
import { passwordCompromessa } from './password-comuni.js';
import type { Ruolo } from './permessi.js';

/** Lunghezza minima della password (docs/10). La massima limita il costo di argon2id. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email non valida' }));

const nome = z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(100);

const nuovaPassword = z
  .string()
  .min(PASSWORD_MIN, { error: `La password deve avere almeno ${String(PASSWORD_MIN)} caratteri` })
  .max(PASSWORD_MAX, {
    error: `La password può avere al massimo ${String(PASSWORD_MAX)} caratteri`,
  })
  // F-082: niente password note dalle violazioni (lista locale).
  .refine((p) => !passwordCompromessa(p), {
    error: 'Password troppo comune o già comparsa in violazioni di dati: scegline un’altra',
  });

export const schemaRegistrazione = z.object({
  email,
  password: nuovaPassword,
  nome,
  cognome: nome.optional(),
});
export type DatiRegistrazione = z.infer<typeof schemaRegistrazione>;

/** Al login non si ripetono le regole della password: l'errore resta generico. */
export const schemaLogin = z.object({
  email,
  password: z.string().min(1, { error: 'Campo obbligatorio' }).max(PASSWORD_MAX),
});
export type DatiLogin = z.infer<typeof schemaLogin>;

/** Token dei link monouso (reset password, verifica email): solo caratteri da URL. */
const token = z.string().regex(/^[A-Za-z0-9._-]{16,2048}$/, { error: 'Collegamento non valido' });

/** F-010: richiesta del link di recupero. La risposta è sempre la stessa (nessun indizio). */
export const schemaRecuperoPassword = z.object({ email });
export type DatiRecuperoPassword = z.infer<typeof schemaRecuperoPassword>;

/** F-010: nuova password con il token del link di recupero. */
export const schemaNuovaPassword = z.object({ token, password: nuovaPassword });
export type DatiNuovaPassword = z.infer<typeof schemaNuovaPassword>;

/** F-010: conferma dell'indirizzo email con il token del link. */
export const schemaVerificaEmail = z.object({ token });
export type DatiVerificaEmail = z.infer<typeof schemaVerificaEmail>;

/**
 * Validità dei link monouso inviati via email, in ore (F-129: unico punto usato da api, testi
 * delle email e interfaccia). Parametri tecnici di sicurezza, non valori HACCP.
 */
/** Parametri tecnici (non HACCP): validità dei link inviati per email. */
export const VALIDITA_LINK_ORE = { resetPassword: 1, verificaEmail: 24, invito: 168 } as const;

/** F-129: attesa minima tra due reinvii del link di verifica allo stesso utente (secondi). */
export const ATTESA_REINVIO_VERIFICA_SECONDI = 60;

/**
 * F-011: ruoli "sensibili" (Amministratore e Consulente). Non entrano dai dispositivi condivisi
 * con il solo PIN (F-022).
 */
export const RUOLI_DUE_FATTORI: readonly Ruolo[] = ['admin', 'consulente'];

/**
 * F-235: ruoli per cui la verifica in due passaggi è obbligatoria. Vuoto: la 2FA con l'app di
 * autenticazione (TOTP) non si attiva più dall'interfaccia; tornerà obbligatoria con il codice
 * via email (F-236).
 */
export const RUOLI_DUE_FATTORI_OBBLIGATORIA: readonly Ruolo[] = [];

/**
 * F-011: codice dell'app di autenticazione (6 cifre) o codice di backup (lettere e cifre, il
 * trattino è facoltativo). Spazi ignorati.
 */
export const schemaCodiceDueFattori = z.object({
  codice: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .pipe(
      z.string().regex(/^(\d{6}|[A-Za-z0-9]{5}-?[A-Za-z0-9]{5})$/, { error: 'Codice non valido' }),
    ),
});
export type DatiCodiceDueFattori = z.input<typeof schemaCodiceDueFattori>;
