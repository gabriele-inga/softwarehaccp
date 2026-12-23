import { z } from 'zod';
import { passwordCompromessa } from './password-comuni.js';
import { RUOLI, type Ruolo } from './permessi.js';

/** Lunghezza minima della password (docs/10). La massima limita il costo di argon2id. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email non valida' }));

const nome = z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(100);

/** F-402: messaggi delle regole della password usati anche dall'api (stessi testi ovunque). */
export const MESSAGGI_PASSWORD = {
  soloSpazi: 'La password non può essere fatta solo di spazi',
  contieneEmail: 'La password non può contenere il tuo indirizzo email',
  ugualeAPrima: 'Scegli una password diversa da quella di prima',
} as const;

const nuovaPassword = z
  .string()
  .min(PASSWORD_MIN, { error: `La password deve avere almeno ${String(PASSWORD_MIN)} caratteri` })
  .max(PASSWORD_MAX, {
    error: `La password può avere al massimo ${String(PASSWORD_MAX)} caratteri`,
  })
  // F-402 (B-39): niente password di soli spazi (o altri caratteri invisibili).
  .refine((p) => p.trim() !== '', { error: MESSAGGI_PASSWORD.soloSpazi })
  // F-082: niente password note dalle violazioni (lista locale).
  .refine((p) => !passwordCompromessa(p), {
    error: 'Password troppo comune o già comparsa in violazioni di dati: scegline un’altra',
  });

/**
 * F-402 (B-12): la password non può essere l'indirizzo email né contenerlo (maiuscole e spazi
 * ignorati). Vale per la registrazione, il recupero e il cambio dal profilo (lato api).
 */
export function passwordContieneEmail(password: string, email: string): boolean {
  const indirizzo = email.trim().toLowerCase();
  return indirizzo !== '' && password.replace(/\s+/g, '').toLowerCase().includes(indirizzo);
}

export const schemaRegistrazione = z
  .object({
    email,
    password: nuovaPassword,
    nome,
    cognome: nome.optional(),
    /**
     * F-406: token del link d'invito. Con un invito valido per la stessa email l'indirizzo è già
     * confermato (il link è arrivato lì) e la sessione si apre subito; senza, serve il link di
     * conferma prima del primo accesso.
     */
    invito: z
      .string()
      .regex(/^[A-Za-z0-9_-]{32,128}$/)
      .optional(),
  })
  .refine((d) => !passwordContieneEmail(d.password, d.email), {
    path: ['password'],
    error: MESSAGGI_PASSWORD.contieneEmail,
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

/** F-264: nuova password dal profilo, con quella attuale. */
export const schemaCambioPassword = z
  .object({
    attuale: z.string().min(1, { error: 'Campo obbligatorio' }).max(PASSWORD_MAX),
    nuova: nuovaPassword,
  })
  .refine((d) => d.attuale !== d.nuova, {
    path: ['nuova'],
    error: 'La nuova password è uguale a quella attuale',
  });
export type DatiCambioPassword = z.infer<typeof schemaCambioPassword>;

/** F-264: nome dell'account, uguale in tutte le aziende. Cognome vuoto = nessuno. */
export const schemaNomeUtente = z.object({
  nome,
  cognome: z
    .string()
    .trim()
    .max(100)
    .transform((v) => v || null),
});
export type DatiNomeUtente = z.input<typeof schemaNomeUtente>;

/**
 * F-406: nuovo link di conferma senza sessione (dall'accesso con l'email non confermata).
 * La risposta è sempre la stessa: nessun indizio su quali email sono registrate.
 */
export const schemaReinvioVerifica = z.object({ email }).partial();
export type DatiReinvioVerifica = z.infer<typeof schemaReinvioVerifica>;

/** F-010: conferma dell'indirizzo email con il token del link. */
export const schemaVerificaEmail = z.object({ token });
export type DatiVerificaEmail = z.infer<typeof schemaVerificaEmail>;

/**
 * F-402 (B-29): esito del link di conferma; aperto di nuovo dice che era già confermato.
 * F-406: `accesso` ⇒ la conferma ha aperto la sessione (primo accesso dal link).
 */
export const schemaEsitoVerificaEmail = z.object({
  giaConfermata: z.boolean(),
  accesso: z.boolean(),
});
export type EsitoVerificaEmail = z.infer<typeof schemaEsitoVerificaEmail>;

/**
 * Validità dei link monouso inviati via email, in ore (F-129: unico punto usato da api, testi
 * delle email e interfaccia). Parametri tecnici di sicurezza, non valori HACCP.
 */
/** Parametri tecnici (non HACCP): validità dei link inviati per email. */
export const VALIDITA_LINK_ORE = { resetPassword: 1, verificaEmail: 24, invito: 168 } as const;

/**
 * F-082: login sbagliati per email prima del blocco temporaneo e durata della finestra.
 * Parametri tecnici di sicurezza (non HACCP), unico punto per api e pagina di accesso (F-402).
 */
export const BLOCCO_ACCESSI_ACCOUNT = { tentativi: 10, minuti: 15 } as const;

/** F-129: attesa minima tra due reinvii del link di verifica allo stesso utente (secondi). */
export const ATTESA_REINVIO_VERIFICA_SECONDI = 60;

/**
 * F-011: ruoli "sensibili" (Amministratore e Consulente). Non entrano dai dispositivi condivisi
 * con il solo PIN (F-022).
 */
export const RUOLI_DUE_FATTORI: readonly Ruolo[] = ['admin', 'consulente'];

/**
 * F-236: verifica in due passaggi con un codice monouso inviato per email al login (sostituisce
 * la TOTP di F-011). Parametri tecnici di sicurezza, non valori HACCP: unico punto usato da api,
 * testo dell'email e interfaccia. // ESEMPIO – valore dimostrativo (modificabile qui)
 */
export const CODICE_EMAIL = {
  /** Cifre del codice. */
  cifre: 6,
  /** Validità di un codice dall'invio. */
  validitaMinuti: 10,
  /** Durata massima della sfida (password corretta, sessione non ancora aperta). */
  durataSfidaMinuti: 15,
  /** Codici errati ammessi in una sfida (anche dopo un reinvio) prima di ripartire dalla password. */
  tentativiPerSfida: 5,
  /** Invii in una sfida (il primo compreso). */
  inviiPerSfida: 3,
  /** Attesa minima tra due invii nella stessa sfida. */
  attesaReinvioSecondi: 60,
  /** Codici errati per account (tutte le sfide) che bloccano la verifica fino a fine finestra. */
  fallitiPerAccount: 10,
  finestraBloccoMinuti: 15,
} as const;

/** F-236: codice ricevuto via email (solo cifre; spazi ignorati). */
export const schemaCodiceEmail = z.object({
  codice: z
    .string()
    .transform((v) => v.replace(/\s+/g, ''))
    .pipe(
      z.string().regex(new RegExp(`^\\d{${String(CODICE_EMAIL.cifre)}}$`), {
        error: `Il codice è di ${String(CODICE_EMAIL.cifre)} cifre`,
      }),
    ),
});
export type DatiCodiceEmail = z.input<typeof schemaCodiceEmail>;

/**
 * F-236: ruoli dell'azienda per cui l'accesso richiede il codice via email (scelta
 * dell'Amministratore; vuoto = nessuno). Senza ripetizioni.
 */
export const schemaVerificaAccesso = z.object({
  ruoli: z
    .array(z.enum(RUOLI))
    .max(RUOLI.length)
    .transform((r) => RUOLI.filter((x) => r.includes(x))),
});
export type DatiVerificaAccesso = z.input<typeof schemaVerificaAccesso>;
export type VerificaAccesso = z.output<typeof schemaVerificaAccesso>;
