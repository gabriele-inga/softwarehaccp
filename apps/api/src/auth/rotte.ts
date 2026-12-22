import {
  auditAccesso,
  hashPasswordUtente,
  leggiSessioneDispositivo,
  membershipAttive,
  giroInizialeDaFare,
  modificaNomeUtente,
  segnaGiroIniziale,
  verificaEmailRichiesta,
  type Db,
} from '@haccp/db';
import {
  ATTESA_REINVIO_VERIFICA_SECONDI,
  MESSAGGI_PASSWORD,
  passwordContieneEmail,
  schemaCambioPassword,
  schemaErrore,
  schemaEsitoVerificaEmail,
  schemaLogin,
  schemaNomeUtente,
  schemaNuovaPassword,
  schemaRecuperoPassword,
  schemaRegistrazione,
  schemaVerificaEmail,
  schemaRispostaLogin,
  schemaRispostaMe,
  schemaRispostaRegistrazione,
  schemaRispostaUtente,
} from '@haccp/shared';
import { APIError } from 'better-auth/api';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi, inviaErrore } from '../errori.js';
import { metadatiRichiesta } from '../richiesta.js';
import { CODICE_UTENTE_NON_ATTIVO, type AccodaEmail, type Auth } from './auth.js';
import { avviaSfidaCodiceEmail, rotteCodiceEmail } from './codice-email/rotte.js';
import { aggiungiCookie } from './cookie.js';
import { verificaPassword } from './password.js';

export interface DipendenzeAuth {
  db: Db;
  auth: Auth;
}

interface UtenteBetterAuth {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  cognome?: string | null;
}

/** Stesso messaggio per email inesistente, password errata e utente non attivo. */
const MESSAGGIO_CREDENZIALI = 'Email o password non corretti';

function utentePubblico(u: UtenteBetterAuth) {
  return {
    id: u.id,
    email: u.email,
    nome: u.name,
    cognome: u.cognome ?? null,
    emailVerificata: u.emailVerified,
  };
}

/** Riporta sulla risposta i cookie impostati da Better Auth (es. rinnovo della sessione). */
export function copiaCookie(reply: FastifyReply, headers: Headers): void {
  const cookie = headers.getSetCookie();
  if (cookie.length > 0) void reply.header('set-cookie', cookie);
}

/** Errori di Better Auth che significano "credenziali rifiutate" (→ login fallito). */
const CODICI_CREDENZIALI = new Set([
  'INVALID_EMAIL_OR_PASSWORD',
  'INVALID_EMAIL',
  'INVALID_PASSWORD',
  CODICE_UTENTE_NON_ATTIVO,
]);

function codiceAuth(e: unknown): string {
  return e instanceof APIError && typeof e.body?.code === 'string' ? e.body.code : '';
}

/** Email digitata nel tentativo di login, anche se il corpo non supera la validazione. */
function emailTentata(corpo: unknown): string | null {
  if (typeof corpo !== 'object' || corpo === null || !('email' in corpo)) return null;
  return typeof corpo.email === 'string' ? corpo.email : null;
}

/** Email nel contenuto (non ancora verificato) del link di conferma, un JWT di Better Auth. */
function emailDelLink(token: string): string | null {
  try {
    const contenuto: unknown = JSON.parse(
      Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'),
    );
    return z.object({ email: z.string() }).safeParse(contenuto).data?.email ?? null;
  } catch {
    return null;
  }
}

/** Traduce gli errori di Better Auth nel formato di docs/06; il resto diventa un 500. */
function erroreAuth(reply: FastifyReply, e: unknown): FastifyReply {
  if (!(e instanceof APIError)) throw e;
  const codice = codiceAuth(e);
  if (CODICI_CREDENZIALI.has(codice)) {
    return inviaErrore(reply, 401, 'CREDENZIALI_NON_VALIDE', MESSAGGIO_CREDENZIALI);
  }
  switch (codice) {
    case 'PASSWORD_TOO_SHORT':
    case 'PASSWORD_TOO_LONG':
      return inviaErrore(reply, 400, 'VALIDAZIONE', 'Password non valida');
    // F-010: link di verifica o di recupero scaduto, già usato o manomesso.
    case 'INVALID_TOKEN':
    case 'TOKEN_EXPIRED':
    case 'USER_NOT_FOUND':
      return inviaErrore(
        reply,
        400,
        'COLLEGAMENTO_NON_VALIDO',
        'Il collegamento non è valido o è scaduto',
      );
    default:
      throw e;
  }
}

/**
 * Scrive l'evento di accesso di una sessione appena creata. Better Auth ha già salvato la
 * sessione nella propria transazione: se l'audit fallisce la sessione viene eliminata (il cookie
 * non arriva al client), così non esiste un accesso riuscito senza traccia.
 */
async function auditNuovaSessione<T>(
  auth: Auth,
  token: string | null,
  scrivi: () => Promise<T>,
): Promise<T> {
  try {
    return await scrivi();
  } catch (e) {
    if (token) await (await auth.$context).internalAdapter.deleteSession(token);
    throw e;
  }
}

/**
 * Rotte di autenticazione e sessione (docs/06 "Auth e sessione"), da registrare sotto `/api/v1`.
 * Registrazione, login riuscito/fallito e logout finiscono in `audit_accessi` (docs/09).
 */
export function rotteAuth(
  istanza: FastifyInstance,
  dipendenze: DipendenzeAuth & { accodaEmail: AccodaEmail },
): void {
  const { db, auth } = dipendenze;
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** F-236: apre la sessione dopo la seconda fase del login (codice via email) e la registra. */
  async function completaAccesso(req: FastifyRequest, reply: FastifyReply, utenteId: string) {
    let risultato;
    try {
      risultato = await auth.api.apriSessioneDueFattori({
        body: { utenteId },
        returnHeaders: true,
      });
    } catch (e) {
      return erroreAuth(reply, e);
    }
    const { headers, response } = risultato;
    await auditNuovaSessione(auth, response.token, () =>
      auditAccesso(db, { azione: 'login', utenteId, ...metadatiRichiesta(req) }),
    );
    for (const c of headers.getSetCookie()) aggiungiCookie(reply, c);
    return reply.send({ esito: 'accesso' as const, utente: utentePubblico(response.user) });
  }

  rotteCodiceEmail(istanza, dipendenze, completaAccesso);

  /**
   * F-402 (B-12, B-40): regole della nuova password che dipendono dall'account: non contiene
   * l'indirizzo email e non è quella attuale. 400 `VALIDAZIONE` sul campo, come lo schema.
   */
  async function controllaNuovaPassword(
    utente: { id: string; email: string },
    password: string,
    campo: string,
  ): Promise<void> {
    const rifiuta = (messaggio: string) =>
      new ErroreApi(400, 'VALIDAZIONE', messaggio, { [campo]: [messaggio] });
    if (passwordContieneEmail(password, utente.email)) {
      throw rifiuta(MESSAGGI_PASSWORD.contieneEmail);
    }
    const hash = await hashPasswordUtente(db, utente.id);
    if (hash && (await verificaPassword({ hash, password }))) {
      throw rifiuta(MESSAGGI_PASSWORD.ugualeAPrima);
    }
  }

  /**
   * F-264: sessione di chi cambia il proprio account. Sul tablet condiviso (accesso con il PIN,
   * F-022) non si può: il cambio della password aprirebbe lì una sessione personale completa.
   */
  async function sessionePersonale(req: FastifyRequest) {
    const s = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!s) throw new ErroreApi(401, 'NON_AUTENTICATO', 'Accesso richiesto');
    if ((await leggiSessioneDispositivo(db, s.session.id))?.dispositivoId) {
      throw new ErroreApi(
        403,
        'DISPOSITIVO_CONDIVISO',
        'Dal dispositivo condiviso il profilo non si modifica: accedi con email e password',
      );
    }
    return s;
  }

  app.post(
    '/auth/registrazione',
    {
      schema: {
        tags: ['auth'],
        summary:
          'Registrazione con email e password (apre la sessione); email già registrata: risposta neutra',
        body: schemaRegistrazione,
        response: { 201: schemaRispostaRegistrazione, 400: schemaErrore },
      },
    },
    async (req, reply) => {
      const { email, password, nome, cognome } = req.body;
      let risultato;
      try {
        risultato = await auth.api.signUpEmail({
          body: { email, password, name: nome, ...(cognome ? { cognome } : {}) },
          headers: fromNodeHeaders(req.headers),
          returnHeaders: true,
        });
      } catch (e) {
        const codice = codiceAuth(e);
        if (
          codice === 'USER_ALREADY_EXISTS' ||
          codice === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'
        ) {
          await avvisaAccountEsistente(email);
          return reply.code(201).send({ esito: 'email_inviata' as const });
        }
        return erroreAuth(reply, e);
      }
      const { headers, response } = risultato;
      await auditNuovaSessione(auth, response.token, () =>
        auditAccesso(db, {
          azione: 'registrazione',
          utenteId: response.user.id,
          ...metadatiRichiesta(req),
        }),
      );
      copiaCookie(reply, headers);
      return reply.code(201).send({ utente: utentePubblico(response.user) });
    },
  );

  app.post(
    '/auth/login',
    {
      schema: {
        tags: ['auth'],
        summary: 'Login con email e password',
        body: schemaLogin,
        response: { 200: schemaRispostaLogin, 401: schemaErrore, 429: schemaErrore },
      },
      // L'input non valido non diventa un 400: arriva all'handler, che risponde come a
      // credenziali errate e registra il tentativo.
      attachValidation: true,
    },
    async (req, reply) => {
      const meta = metadatiRichiesta(req);
      const fallito = () =>
        auditAccesso(db, {
          azione: 'login_fallito',
          email: emailTentata(req.body as unknown),
          ...meta,
        });
      // Anche un input malformato riceve la risposta generica: niente indizi sull'account.
      if (req.validationError) {
        await fallito();
        return inviaErrore(reply, 401, 'CREDENZIALI_NON_VALIDE', MESSAGGIO_CREDENZIALI);
      }
      let risultato;
      try {
        risultato = await auth.api.signInEmail({
          body: req.body,
          headers: fromNodeHeaders(req.headers),
          returnHeaders: true,
        });
      } catch (e) {
        if (CODICI_CREDENZIALI.has(codiceAuth(e))) await fallito();
        return erroreAuth(reply, e);
      }
      const { headers, response } = risultato;
      const serveCodice = await auditNuovaSessione(auth, response.token, () =>
        verificaEmailRichiesta(db, response.user.id),
      );
      // F-236: per un ruolo che lo richiede la password non basta. La sessione appena creata da
      // Better Auth si elimina (il cookie non arriva al client) e al suo posto c'è una sfida a
      // tempo con un codice inviato per email.
      if (serveCodice) {
        await (await auth.$context).internalAdapter.deleteSession(response.token);
        return avviaSfidaCodiceEmail(dipendenze, req, reply, response.user.id);
      }
      await auditNuovaSessione(auth, response.token, () =>
        auditAccesso(db, { azione: 'login', utenteId: response.user.id, ...meta }),
      );
      copiaCookie(reply, headers);
      return reply.send({ esito: 'accesso' as const, utente: utentePubblico(response.user) });
    },
  );

  // F-010. Stessa risposta con o senza account: nessun indizio su quali email sono registrate.
  app.post(
    '/auth/password/recupero',
    {
      schema: {
        tags: ['auth'],
        summary: "Invia (se l'account esiste) il link monouso per reimpostare la password",
        body: schemaRecuperoPassword,
        response: { 204: z.null().describe('Richiesta ricevuta'), 400: schemaErrore },
      },
    },
    async (req, reply) => {
      await auth.api.requestPasswordReset({
        body: { email: req.body.email },
        headers: fromNodeHeaders(req.headers),
      });
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/auth/password/reimposta',
    {
      schema: {
        tags: ['auth'],
        summary: 'Reimposta la password con il link monouso (chiude tutte le sessioni)',
        body: schemaNuovaPassword,
        response: { 204: z.null().describe('Password reimpostata'), 400: schemaErrore },
      },
    },
    async (req, reply) => {
      // Prima di consumare il link: una password rifiutata non lo brucia. Un link non valido o
      // scaduto lo segnala Better Auth (400 `COLLEGAMENTO_NON_VALIDO`).
      const contesto = await auth.$context;
      const verifica = await contesto.internalAdapter.findVerificationValue(
        `reset-password:${req.body.token}`,
      );
      if (verifica && verifica.expiresAt > new Date()) {
        const utente = await contesto.internalAdapter.findUserById(verifica.value);
        if (utente) await controllaNuovaPassword(utente, req.body.password, 'password');
      }
      try {
        await auth.api.resetPassword({
          body: { token: req.body.token, newPassword: req.body.password },
          headers: fromNodeHeaders(req.headers),
        });
      } catch (e) {
        return erroreAuth(reply, e);
      }
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/auth/password/cambia',
    {
      schema: {
        tags: ['auth'],
        summary: 'Cambia la password con quella attuale (chiude le altre sessioni)',
        security: [{ sessione: [] }],
        body: schemaCambioPassword,
        response: {
          204: z.null().describe('Password cambiata'),
          400: schemaErrore,
          401: schemaErrore,
          403: schemaErrore,
          429: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const { user } = await sessionePersonale(req);
      // L'uguaglianza con la password attuale la controlla già lo schema.
      if (passwordContieneEmail(req.body.nuova, user.email)) {
        const messaggio = MESSAGGI_PASSWORD.contieneEmail;
        throw new ErroreApi(400, 'VALIDAZIONE', messaggio, { nuova: [messaggio] });
      }
      let risultato;
      try {
        risultato = await auth.api.changePassword({
          body: {
            currentPassword: req.body.attuale,
            newPassword: req.body.nuova,
            revokeOtherSessions: true,
          },
          headers: fromNodeHeaders(req.headers),
          returnHeaders: true,
        });
      } catch (e) {
        if (codiceAuth(e) === 'INVALID_PASSWORD') {
          return inviaErrore(
            reply,
            403,
            'PASSWORD_ATTUALE_ERRATA',
            'La password attuale non è corretta',
          );
        }
        return erroreAuth(reply, e);
      }
      const { headers, response } = risultato;
      await auditNuovaSessione(auth, response.token, () =>
        auditAccesso(db, {
          azione: 'reset_password',
          utenteId: user.id,
          ...metadatiRichiesta(req),
        }),
      );
      copiaCookie(reply, headers);
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/auth/email/verifica',
    {
      schema: {
        tags: ['auth'],
        summary: "Conferma l'indirizzo email con il link ricevuto",
        body: schemaVerificaEmail,
        response: { 200: schemaEsitoVerificaEmail, 400: schemaErrore },
      },
    },
    async (req, reply) => {
      // F-402 (B-29): il link vale finché non scade e Better Auth risponde allo stesso modo anche
      // se l'indirizzo era già confermato. Lo stato si legge prima, dall'email del link; la firma
      // e la scadenza le verifica `verifyEmail` (un link manomesso resta un errore).
      const email = emailDelLink(req.body.token);
      const prima = email
        ? await (await auth.$context).internalAdapter.findUserByEmail(email)
        : null;
      try {
        await auth.api.verifyEmail({
          query: { token: req.body.token },
          headers: fromNodeHeaders(req.headers),
        });
      } catch (e) {
        return erroreAuth(reply, e);
      }
      return reply.send({ giaConfermata: prima?.user.emailVerified === true });
    },
  );

  // F-402 (B-13): al più un avviso «hai già un account» per utente ogni ora (in memoria, per
  // istanza): ripetere la registrazione non inonda la casella del titolare.
  const ultimoAvviso = new Map<string, number>();
  async function avvisaAccountEsistente(email: string): Promise<void> {
    const trovato = await (await auth.$context).internalAdapter.findUserByEmail(email);
    if (!trovato) return;
    const adesso = Date.now();
    const ora = 3600 * 1000;
    const precedente = ultimoAvviso.get(trovato.user.id);
    if (precedente !== undefined && adesso - precedente < ora) return;
    for (const [id, quando] of ultimoAvviso) if (adesso - quando >= ora) ultimoAvviso.delete(id);
    ultimoAvviso.set(trovato.user.id, adesso);
    await dipendenze.accodaEmail({
      modello: 'account_esistente',
      destinatario: { tipo: 'utente', utenteId: trovato.user.id },
      parametri: {},
    });
  }

  // F-129. Una richiesta per utente ogni ATTESA_REINVIO_VERIFICA_SECONDI. Il limite è in memoria
  // (per istanza): il rate limit condiviso tra istanze arriva con F-082.
  const ultimoReinvio = new Map<string, number>();
  app.post(
    '/auth/email/reinvia',
    {
      schema: {
        tags: ['auth'],
        summary: "Invia di nuovo il link per confermare l'email dell'utente della sessione",
        security: [{ sessione: [] }],
        response: {
          204: z.null().describe('Email accodata'),
          401: schemaErrore,
          409: schemaErrore,
          429: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const headers = fromNodeHeaders(req.headers);
      const sessione = await auth.api.getSession({ headers });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const { user } = sessione;
      if (user.emailVerified) {
        return inviaErrore(reply, 409, 'EMAIL_GIA_VERIFICATA', "L'email è già confermata");
      }
      const adesso = Date.now();
      const attesaMs = ATTESA_REINVIO_VERIFICA_SECONDI * 1000;
      const precedente = ultimoReinvio.get(user.id);
      if (precedente !== undefined && adesso - precedente < attesaMs) {
        void reply.header(
          'retry-after',
          String(Math.ceil((precedente + attesaMs - adesso) / 1000)),
        );
        return inviaErrore(
          reply,
          429,
          'TROPPE_RICHIESTE',
          'Attendi prima di richiedere un nuovo invio',
        );
      }
      for (const [id, quando] of ultimoReinvio) {
        if (adesso - quando >= attesaMs) ultimoReinvio.delete(id);
      }
      ultimoReinvio.set(user.id, adesso);
      await auth.api.sendVerificationEmail({ body: { email: user.email }, headers });
      return reply.code(204).send(null);
    },
  );

  // Idempotente: senza sessione valida si limita a cancellare il cookie (e non scrive audit).
  app.post(
    '/auth/logout',
    {
      schema: {
        tags: ['auth'],
        summary: 'Logout (idempotente)',
        response: { 204: z.null().describe('Sessione chiusa') },
      },
    },
    async (req, reply) => {
      const headersRichiesta = fromNodeHeaders(req.headers);
      const sessione = await auth.api.getSession({ headers: headersRichiesta });
      if (sessione) {
        // Prima l'audit: se fallisce la sessione resta valida e il logout si può ripetere.
        await auditAccesso(db, {
          azione: 'logout',
          utenteId: sessione.user.id,
          ...metadatiRichiesta(req),
        });
        const { headers } = await auth.api.signOut({
          headers: headersRichiesta,
          returnHeaders: true,
        });
        copiaCookie(reply, headers);
      } else {
        const ctx = await auth.$context;
        const nome = ctx.authCookies.sessionToken.name;
        void reply.header(
          'set-cookie',
          `${nome}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`,
        );
      }
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/me',
    {
      schema: {
        tags: ['auth'],
        summary: 'Utente della sessione e membership attive',
        security: [{ sessione: [] }],
        response: { 200: schemaRispostaMe, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const { headers, response } = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      if (!response) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      copiaCookie(reply, headers);
      const membership = await membershipAttive(db, response.user.id);
      return reply.send({
        utente: utentePubblico(response.user),
        giroDaFare: await giroInizialeDaFare(db, response.user.id),
        membership: membership.map((m) => ({ ...m, validoAl: m.validoAl?.toISOString() ?? null })),
      });
    },
  );

  app.patch(
    '/me',
    {
      schema: {
        tags: ['auth'],
        summary: "Cambia nome e cognome dell'account (uguali in tutte le aziende)",
        security: [{ sessione: [] }],
        body: schemaNomeUtente,
        response: {
          200: schemaRispostaUtente,
          400: schemaErrore,
          401: schemaErrore,
          403: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const { user } = await sessionePersonale(req);
      const r = await modificaNomeUtente(db, user.id, req.body, metadatiRichiesta(req));
      if (!r) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      return reply.send({ utente: { ...utentePubblico(user), ...r } });
    },
  );
  // F-277: anche dal tablet condiviso (accesso con il PIN): riguarda solo il proprio giro guidato.
  app.post(
    '/me/giro-iniziale',
    {
      schema: {
        tags: ['auth'],
        summary: 'Segna finito (o saltato) il giro guidato iniziale',
        security: [{ sessione: [] }],
        response: { 204: z.null().describe('Segnato'), 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const s = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!s) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      await segnaGiroIniziale(db, s.user.id);
      return reply.code(204).send(null);
    },
  );
}
