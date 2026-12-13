import { auditAccesso, schema, utenteAttivo, type Db } from '@haccp/db';
import { PASSWORD_MAX, PASSWORD_MIN, VALIDITA_LINK_ORE, type JobEmail } from '@haccp/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { z } from 'zod';
import { hashPassword, verificaPassword } from './password.js';

/** Accoda un'email per il worker (F-009): l'api non invia mai direttamente. */
export type AccodaEmail = (job: JobEmail) => Promise<void>;

export interface OpzioniAuth {
  db: Db;
  segreto: string;
  baseUrl: string;
  accodaEmail: AccodaEmail;
}

/** Validità dei link monouso in secondi, da `VALIDITA_LINK_ORE` (unico punto, F-129). */
export const SCADENZA_RESET_PASSWORD = VALIDITA_LINK_ORE.resetPassword * 3600;
export const SCADENZA_VERIFICA_EMAIL = VALIDITA_LINK_ORE.verificaEmail * 3600;

/**
 * Apre la sessione di un utente che ha appena superato la seconda fase del login (il codice via
 * email lo verifica la rotta `/auth/codice/verifica`, F-236) o il PIN di un dispositivo
 * condiviso (F-022). Solo lato server: l'handler HTTP di
 * Better Auth non è montato, quindi l'endpoint si raggiunge unicamente da `auth.api`.
 */
const pluginSessioneDueFattori = {
  id: 'haccp-sessione-due-fattori',
  endpoints: {
    apriSessioneDueFattori: createAuthEndpoint(
      '/haccp/sessione-due-fattori',
      {
        method: 'POST',
        body: z.object({ utenteId: z.uuid() }),
        metadata: { SERVER_ONLY: true },
      },
      async (ctx) => {
        const user = await ctx.context.internalAdapter.findUserById(ctx.body.utenteId);
        if (!user) throw new APIError('UNAUTHORIZED', { code: 'USER_NOT_FOUND' });
        const session = await ctx.context.internalAdapter.createSession(user.id);
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ token: session.token, user });
      },
    ),
  },
};

/** Codice interno usato quando un utente disattivato/pseudonimizzato tenta l'accesso. */
export const CODICE_UTENTE_NON_ATTIVO = 'UTENTE_NON_ATTIVO';

/**
 * Better Auth self-hosted (Q-103) sulle tabelle `utente`, `sessione`, `account_auth`,
 * `verifica_auth`. Non montiamo il suo handler HTTP: le rotte di `rotte.ts` chiamano
 * `auth.api.*`, così path, validazione ed errori restano quelli di docs/06.
 */
export function creaAuth({ db, segreto, baseUrl, accodaEmail }: OpzioniAuth) {
  return betterAuth({
    appName: 'HACCP',
    secret: segreto,
    baseURL: baseUrl,
    basePath: '/api/v1/auth',
    trustedOrigins: [baseUrl],
    telemetry: { enabled: false },
    // Il rate limit si applica a livello Fastify (F-082); quello interno vale solo per l'handler.
    rateLimit: { enabled: false },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.utente,
        session: schema.sessione,
        account: schema.accountAuth,
        verification: schema.verificaAuth,
      },
    }),
    user: {
      fields: {
        name: 'nome',
        image: 'immagine',
        emailVerified: 'emailVerificata',
        createdAt: 'creatoIl',
        updatedAt: 'aggiornatoIl',
      },
      additionalFields: {
        cognome: { type: 'string', required: false, fieldName: 'cognome' },
      },
    },
    session: {
      fields: {
        userId: 'utenteId',
        expiresAt: 'scadeIl',
        ipAddress: 'ip',
        createdAt: 'creatoIl',
        updatedAt: 'aggiornatoIl',
      },
      // Scadenza per inattività: ogni giorno di uso la sessione si rinnova per altri 7 giorni.
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      // Niente cache nel cookie: una sessione revocata smette subito di valere.
      cookieCache: { enabled: false },
    },
    account: {
      fields: {
        userId: 'utenteId',
        providerId: 'provider',
        password: 'passwordHash',
        accessTokenExpiresAt: 'accessTokenScadeIl',
        refreshTokenExpiresAt: 'refreshTokenScadeIl',
        createdAt: 'creatoIl',
        updatedAt: 'aggiornatoIl',
      },
    },
    verification: {
      fields: {
        identifier: 'identificatore',
        value: 'valore',
        expiresAt: 'scadeIl',
        createdAt: 'creatoIl',
        updatedAt: 'aggiornatoIl',
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      password: { hash: hashPassword, verify: verificaPassword },
      // F-010: l'accesso non attende la verifica dell'email (la verifica è un segnale, non un
      // blocco: gli inviti e i ruoli la potranno richiedere).
      requireEmailVerification: false,
      autoSignIn: true,
      // Link monouso: il token vive in `verifica_auth` e viene cancellato al primo uso.
      resetPasswordTokenExpiresIn: SCADENZA_RESET_PASSWORD,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, token }) =>
        accodaEmail({
          modello: 'reset_password',
          destinatario: { tipo: 'utente', utenteId: user.id },
          parametri: { token },
        }),
      onPasswordReset: ({ user }) =>
        auditAccesso(db, { azione: 'reset_password', utenteId: user.id }),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      expiresIn: SCADENZA_VERIFICA_EMAIL,
      sendVerificationEmail: ({ user, token }) =>
        accodaEmail({
          modello: 'verifica_email',
          destinatario: { tipo: 'utente', utenteId: user.id },
          parametri: { token },
        }),
    },
    plugins: [pluginSessioneDueFattori],
    advanced: {
      cookiePrefix: 'haccp',
      // Cookie `__Secure-…; HttpOnly; Secure; SameSite=Lax` anche in sviluppo: i browser
      // accettano i cookie Secure su http://localhost.
      useSecureCookies: true,
      defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: 'lax' },
      database: { generateId: 'uuid' },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (sessione) => {
            if (!(await utenteAttivo(db, sessione.userId))) {
              throw new APIError('UNAUTHORIZED', {
                code: CODICE_UTENTE_NON_ATTIVO,
                message: 'Utente non attivo',
              });
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof creaAuth>;
