/**
 * Rotte della verifica in due passaggi con codice via email (F-236, docs/06): avvio della sfida
 * dal login, verifica del codice (apre la sessione) e reinvio. Invii, verifiche, codici errati e
 * blocchi finiscono in `audit_accessi`; il codice mai.
 */
import {
  aggiornaSfidaCodiceEmail,
  auditAccesso,
  azzeraCodiceEmailErrato,
  bloccoCodiceEmail,
  creaSfidaCodiceEmail,
  eliminaSfidaCodiceEmail,
  leggiSfidaCodiceEmail,
  registraCodiceEmailErrato,
  type Db,
} from '@haccp/db';
import { CODICE_EMAIL, schemaCodiceEmail, schemaErrore, schemaRispostaLogin } from '@haccp/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { inviaErrore } from '../../errori.js';
import { metadatiRichiesta } from '../../richiesta.js';
import type { AccodaEmail, Auth } from '../auth.js';
import { aggiungiCookie } from '../cookie.js';
import {
  codiceCorrisponde,
  COOKIE_SFIDA_SCADUTO,
  cookieSfida,
  DURATA_SFIDA_SECONDI,
  generaCodice,
  hashCodice,
  hashToken,
  leggiCookieSfida,
  nuovoTokenSfida,
} from './servizio.js';

export interface DipendenzeCodiceEmail {
  db: Db;
  auth: Auth;
  accodaEmail: AccodaEmail;
}

const VALIDITA_CODICE_MS = CODICE_EMAIL.validitaMinuti * 60_000;
const FINESTRA_BLOCCO_SECONDI = CODICE_EMAIL.finestraBloccoMinuti * 60;

/** Chiave dell'HMAC dei codici: dal segreto dell'api (AUTH_SECRET), mai salvata nel DB. */
const segretoDi = async (auth: Auth) => (await auth.$context).secret;

function attesaSecondi(finoA: number): number {
  return Math.max(1, Math.ceil((finoA - Date.now()) / 1000));
}

function bloccato(reply: FastifyReply, finoA: Date): FastifyReply {
  const secondi = attesaSecondi(finoA.getTime());
  void reply.header('retry-after', String(secondi));
  return inviaErrore(
    reply,
    429,
    'ACCOUNT_BLOCCATO',
    'Troppi codici errati: riprova tra qualche minuto',
    { riprovaTraSecondi: secondi },
  );
}

function sfidaNonValida(reply: FastifyReply, messaggio?: string): FastifyReply {
  aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
  return inviaErrore(
    reply,
    401,
    'SFIDA_NON_VALIDA',
    messaggio ?? 'Verifica scaduta o non valida: accedi di nuovo con email e password',
  );
}

async function inviaCodice(
  { db, accodaEmail }: DipendenzeCodiceEmail,
  req: FastifyRequest,
  utenteId: string,
  codice: string,
): Promise<void> {
  await accodaEmail({
    modello: 'codice_accesso',
    destinatario: { tipo: 'utente', utenteId },
    parametri: { codice },
  });
  await auditAccesso(db, { azione: 'codice_email_inviato', utenteId, ...metadatiRichiesta(req) });
}

/**
 * Prima fase superata (password corretta, nessuna sessione aperta): crea la sfida, invia il
 * codice e imposta il cookie della sfida. Con la verifica bloccata per troppi codici errati
 * nessun nuovo codice parte.
 */
export async function avviaSfidaCodiceEmail(
  dipendenze: DipendenzeCodiceEmail,
  req: FastifyRequest,
  reply: FastifyReply,
  utenteId: string,
): Promise<FastifyReply> {
  const { db, auth } = dipendenze;
  const fine = await bloccoCodiceEmail(db, utenteId, CODICE_EMAIL.fallitiPerAccount);
  if (fine) return bloccato(reply, fine);
  const sfida = nuovoTokenSfida();
  const codice = generaCodice();
  const adesso = Date.now();
  await creaSfidaCodiceEmail(
    db,
    sfida.hash,
    {
      utenteId,
      codiceHash: hashCodice(await segretoDi(auth), sfida.hash, codice),
      codiceScadeIl: adesso + VALIDITA_CODICE_MS,
      inviatoIl: adesso,
      invii: 1,
      tentativi: 0,
    },
    new Date(adesso + DURATA_SFIDA_SECONDI * 1000),
  );
  await inviaCodice(dipendenze, req, utenteId, codice);
  aggiungiCookie(reply, cookieSfida(sfida.token));
  return reply.send({ esito: 'codice_richiesto' as const });
}

export function rotteCodiceEmail(
  istanza: FastifyInstance,
  dipendenze: DipendenzeCodiceEmail,
  completaAccesso: (
    req: FastifyRequest,
    reply: FastifyReply,
    utenteId: string,
  ) => Promise<FastifyReply>,
): void {
  const { db, auth } = dipendenze;
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  // Seconda fase del login: la sfida (cookie) arriva da `/auth/login` dopo la password corretta.
  app.post(
    '/auth/codice/verifica',
    {
      schema: {
        tags: ['auth'],
        summary: 'Seconda fase del login: codice ricevuto via email (apre la sessione)',
        body: schemaCodiceEmail,
        response: {
          200: schemaRispostaLogin,
          400: schemaErrore,
          401: schemaErrore,
          429: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const token = leggiCookieSfida(req);
      if (!token) return sfidaNonValida(reply);
      const hash = hashToken(token);
      const sfida = await leggiSfidaCodiceEmail(db, hash);
      if (!sfida) return sfidaNonValida(reply);
      const { utenteId } = sfida;
      const meta = metadatiRichiesta(req);

      const fine = await bloccoCodiceEmail(db, utenteId, CODICE_EMAIL.fallitiPerAccount);
      if (fine) {
        await eliminaSfidaCodiceEmail(db, hash);
        aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
        return bloccato(reply, fine);
      }

      const giusto = codiceCorrisponde(
        await segretoDi(auth),
        hash,
        req.body.codice,
        sfida.codiceHash,
      );
      // Codice giusto ma scaduto: nessuna penalità (non dà nulla a chi tenta), se ne chiede uno nuovo.
      if (giusto && Date.now() > sfida.codiceScadeIl) {
        return inviaErrore(
          reply,
          400,
          'CODICE_SCADUTO',
          'Il codice è scaduto: richiedine uno nuovo',
        );
      }
      if (!giusto) {
        await auditAccesso(db, { azione: 'codice_email_fallito', utenteId, ...meta });
        const falliti = await registraCodiceEmailErrato(db, utenteId, FINESTRA_BLOCCO_SECONDI);
        if (falliti >= CODICE_EMAIL.fallitiPerAccount) {
          await eliminaSfidaCodiceEmail(db, hash);
          await auditAccesso(db, { azione: 'codice_email_bloccato', utenteId, ...meta });
          aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
          return bloccato(
            reply,
            (await bloccoCodiceEmail(db, utenteId, CODICE_EMAIL.fallitiPerAccount)) ??
              new Date(Date.now() + FINESTRA_BLOCCO_SECONDI * 1000),
          );
        }
        const tentativi = sfida.tentativi + 1;
        if (tentativi >= CODICE_EMAIL.tentativiPerSfida) {
          await eliminaSfidaCodiceEmail(db, hash);
          return sfidaNonValida(
            reply,
            'Troppi codici errati: accedi di nuovo con email e password',
          );
        }
        // Aggiornata nel frattempo da un'altra richiesta: nel dubbio la sfida non vale più.
        if (!(await aggiornaSfidaCodiceEmail(db, hash, sfida, { ...sfida, tentativi }))) {
          await eliminaSfidaCodiceEmail(db, hash);
          return sfidaNonValida(reply);
        }
        return inviaErrore(reply, 400, 'CODICE_NON_VALIDO', 'Codice non valido o già usato');
      }

      // Una sfida apre una sola sessione, anche con due richieste concorrenti.
      if (!(await eliminaSfidaCodiceEmail(db, hash))) return sfidaNonValida(reply);
      await azzeraCodiceEmailErrato(db, utenteId);
      await auditAccesso(db, { azione: 'codice_email_verificato', utenteId, ...meta });
      aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
      return completaAccesso(req, reply, utenteId);
    },
  );

  app.post(
    '/auth/codice/reinvia',
    {
      schema: {
        tags: ['auth'],
        summary: 'Invia un nuovo codice per la sfida in corso (il precedente non vale più)',
        response: {
          204: z.null().describe('Nuovo codice accodato'),
          401: schemaErrore,
          429: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const token = leggiCookieSfida(req);
      if (!token) return sfidaNonValida(reply);
      const hash = hashToken(token);
      const sfida = await leggiSfidaCodiceEmail(db, hash);
      if (!sfida) return sfidaNonValida(reply);

      const fine = await bloccoCodiceEmail(db, sfida.utenteId, CODICE_EMAIL.fallitiPerAccount);
      if (fine) {
        await eliminaSfidaCodiceEmail(db, hash);
        aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
        return bloccato(reply, fine);
      }
      if (sfida.invii >= CODICE_EMAIL.inviiPerSfida) {
        await eliminaSfidaCodiceEmail(db, hash);
        return sfidaNonValida(
          reply,
          'Hai già ricevuto il numero massimo di codici: accedi di nuovo con email e password',
        );
      }
      const prossimo = sfida.inviatoIl + CODICE_EMAIL.attesaReinvioSecondi * 1000;
      const attendi = (finoA: number) => {
        const secondi = attesaSecondi(finoA);
        void reply.header('retry-after', String(secondi));
        return inviaErrore(
          reply,
          429,
          'TROPPE_RICHIESTE',
          'Attendi prima di richiedere un nuovo codice',
          { riprovaTraSecondi: secondi },
        );
      };
      if (Date.now() < prossimo) return attendi(prossimo);

      const codice = generaCodice();
      const adesso = Date.now();
      const aggiornata = await aggiornaSfidaCodiceEmail(db, hash, sfida, {
        ...sfida,
        codiceHash: hashCodice(await segretoDi(auth), hash, codice),
        codiceScadeIl: adesso + VALIDITA_CODICE_MS,
        inviatoIl: adesso,
        invii: sfida.invii + 1,
      });
      // Due reinvii insieme (doppio tocco): parte solo il primo.
      if (!aggiornata) return attendi(adesso + CODICE_EMAIL.attesaReinvioSecondi * 1000);
      await inviaCodice(dipendenze, req, sfida.utenteId, codice);
      return reply.code(204).send(null);
    },
  );
}
