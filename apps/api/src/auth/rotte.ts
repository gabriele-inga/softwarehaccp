import { membershipAttive, type Db } from '@haccp/db';
import { schemaLogin, schemaRegistrazione } from '@haccp/shared';
import { APIError } from 'better-auth/api';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { inviaErrore } from '../errori.js';
import { CODICE_UTENTE_NON_ATTIVO, type Auth } from './auth.js';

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

function erroreValidazione(reply: FastifyReply, errore: z.ZodError): FastifyReply {
  return inviaErrore(
    reply,
    400,
    'VALIDAZIONE',
    'Dati non validi',
    z.flattenError(errore).fieldErrors,
  );
}

/** Traduce gli errori di Better Auth nel formato di docs/06; il resto diventa un 500. */
function erroreAuth(reply: FastifyReply, e: unknown): FastifyReply {
  if (!(e instanceof APIError)) throw e;
  const codice = typeof e.body?.code === 'string' ? e.body.code : '';
  switch (codice) {
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_EMAIL':
    case 'INVALID_PASSWORD':
    case CODICE_UTENTE_NON_ATTIVO:
      return inviaErrore(reply, 401, 'CREDENZIALI_NON_VALIDE', MESSAGGIO_CREDENZIALI);
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return inviaErrore(
        reply,
        409,
        'EMAIL_GIA_REGISTRATA',
        'Esiste già un account con questa email',
      );
    case 'PASSWORD_TOO_SHORT':
    case 'PASSWORD_TOO_LONG':
      return inviaErrore(reply, 400, 'VALIDAZIONE', 'Password non valida');
    default:
      throw e;
  }
}

/** Rotte di autenticazione e sessione (docs/06 "Auth e sessione"), da registrare sotto `/api/v1`. */
export function rotteAuth(app: FastifyInstance, { db, auth }: DipendenzeAuth): void {
  app.post('/auth/registrazione', async (req, reply) => {
    const dati = schemaRegistrazione.safeParse(req.body);
    if (!dati.success) return erroreValidazione(reply, dati.error);
    const { email, password, nome, cognome } = dati.data;
    try {
      const { headers, response } = await auth.api.signUpEmail({
        body: { email, password, name: nome, ...(cognome ? { cognome } : {}) },
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      copiaCookie(reply, headers);
      return await reply.code(201).send({ utente: utentePubblico(response.user) });
    } catch (e) {
      return erroreAuth(reply, e);
    }
  });

  app.post('/auth/login', async (req, reply) => {
    const dati = schemaLogin.safeParse(req.body);
    // Anche un input malformato riceve la risposta generica: niente indizi sull'account.
    if (!dati.success) {
      return inviaErrore(reply, 401, 'CREDENZIALI_NON_VALIDE', MESSAGGIO_CREDENZIALI);
    }
    try {
      const { headers, response } = await auth.api.signInEmail({
        body: dati.data,
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      copiaCookie(reply, headers);
      return await reply.send({ utente: utentePubblico(response.user) });
    } catch (e) {
      return erroreAuth(reply, e);
    }
  });

  // Idempotente: senza sessione valida si limita a cancellare il cookie.
  app.post('/auth/logout', async (req, reply) => {
    const headersRichiesta = fromNodeHeaders(req.headers);
    const sessione = await auth.api.getSession({ headers: headersRichiesta });
    if (sessione) {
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
    return reply.code(204).send();
  });

  app.get('/me', async (req, reply) => {
    const { headers, response } = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      returnHeaders: true,
    });
    if (!response) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
    copiaCookie(reply, headers);
    const membership = await membershipAttive(db, response.user.id);
    return reply.send({ utente: utentePubblico(response.user), membership });
  });
}
