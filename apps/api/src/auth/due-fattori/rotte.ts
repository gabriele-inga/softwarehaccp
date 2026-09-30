/**
 * Rotte della 2FA TOTP (F-011, docs/06): attivazione con QR e conferma, seconda fase del login,
 * disattivazione. Attivazione, disattivazione e codici errati finiscono in `audit_accessi`.
 */
import {
  auditAccesso,
  avviaDueFattori,
  confermaDueFattori,
  eliminaDueFattori,
  sostituisciCodiciBackup,
  eliminaSfidaDueFattori,
  leggiDueFattori,
  leggiSfidaDueFattori,
  tentativoFallitoSfida,
  type Db,
} from '@haccp/db';
import {
  schemaAttivazioneDueFattori,
  schemaCodiceDueFattori,
  schemaCodiciBackup,
  schemaErrore,
  schemaRispostaLogin,
} from '@haccp/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import QRCode from 'qrcode';
import { z } from 'zod';
import { inviaErrore } from '../../errori.js';
import { metadatiRichiesta } from '../../richiesta.js';
import type { Auth } from '../auth.js';
import { cifra, decifra } from './cifratura.js';
import {
  aggiungiCookie,
  COOKIE_SFIDA_SCADUTO,
  EMITTENTE_TOTP,
  hashToken,
  leggiCookieSfida,
  stato,
  TENTATIVI_CODICE,
  verificaCodice,
} from './servizio.js';
import {
  generaCodiciBackup,
  generaSegreto,
  hashCodiceBackup,
  inBase32,
  uriOtpauth,
  verificaTotp,
} from './totp.js';

export interface DipendenzeDueFattori {
  db: Db;
  auth: Auth;
  chiaveDueFattori: Buffer;
}

/** Utente della sessione, o risposta 401. */
async function utenteSessione(auth: Auth, req: FastifyRequest, reply: FastifyReply) {
  const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!sessione) {
    await inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
    return null;
  }
  return sessione.user;
}

const codiceNonValido = (reply: FastifyReply) =>
  inviaErrore(reply, 400, 'CODICE_NON_VALIDO', 'Codice non valido o già usato');

export function rotteDueFattori(
  istanza: FastifyInstance,
  { db, auth, chiaveDueFattori }: DipendenzeDueFattori,
  completaAccesso: (
    req: FastifyRequest,
    reply: FastifyReply,
    utenteId: string,
  ) => Promise<FastifyReply>,
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/auth/2fa/attiva',
    {
      schema: {
        tags: ['auth'],
        summary: 'Avvia l’attivazione della 2FA: segreto e QR per l’app di autenticazione',
        security: [{ sessione: [] }],
        response: { 200: schemaAttivazioneDueFattori, 401: schemaErrore, 409: schemaErrore },
      },
    },
    async (req, reply) => {
      const utente = await utenteSessione(auth, req, reply);
      if (!utente) return reply;
      const segreto = generaSegreto();
      if (!(await avviaDueFattori(db, utente.id, cifra(chiaveDueFattori, segreto, utente.id)))) {
        return inviaErrore(
          reply,
          409,
          'DUE_FATTORI_GIA_ATTIVA',
          'La verifica in due passaggi è già attiva',
        );
      }
      const uri = uriOtpauth(segreto, utente.email, EMITTENTE_TOTP);
      const qrSvg = await QRCode.toString(uri, {
        type: 'svg',
        margin: 1,
        errorCorrectionLevel: 'M',
      });
      return reply.send({ segreto: inBase32(segreto).replace(/(.{4})(?=.)/g, '$1 '), uri, qrSvg });
    },
  );

  app.post(
    '/auth/2fa/conferma',
    {
      schema: {
        tags: ['auth'],
        summary: 'Conferma l’attivazione con il primo codice; restituisce i codici di backup',
        security: [{ sessione: [] }],
        body: schemaCodiceDueFattori,
        response: {
          200: schemaCodiciBackup,
          400: schemaErrore,
          401: schemaErrore,
          409: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const utente = await utenteSessione(auth, req, reply);
      if (!utente) return reply;
      const df = await leggiDueFattori(db, utente.id);
      if (!df || df.attivataIl) {
        return inviaErrore(
          reply,
          409,
          'DUE_FATTORI_NON_IN_ATTIVAZIONE',
          'Nessuna attivazione in corso',
        );
      }
      const segreto = decifra(chiaveDueFattori, df.segretoCifrato, utente.id);
      const passo = verificaTotp(segreto, req.body.codice, Date.now());
      if (passo === null) return codiceNonValido(reply);
      const codiciBackup = generaCodiciBackup();
      if (!(await confermaDueFattori(db, utente.id, passo, codiciBackup.map(hashCodiceBackup)))) {
        return inviaErrore(
          reply,
          409,
          'DUE_FATTORI_NON_IN_ATTIVAZIONE',
          'Nessuna attivazione in corso',
        );
      }
      await auditAccesso(db, {
        azione: 'due_fattori_attivata',
        utenteId: utente.id,
        ...metadatiRichiesta(req),
      });
      return reply.send({ codiciBackup });
    },
  );

  // Seconda fase del login: la sfida (cookie) arriva da `/auth/login` dopo la password corretta.
  app.post(
    '/auth/2fa/verifica',
    {
      schema: {
        tags: ['auth'],
        summary: 'Seconda fase del login: codice dell’app o codice di backup (apre la sessione)',
        body: schemaCodiceDueFattori,
        response: { 200: schemaRispostaLogin, 400: schemaErrore, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const sfidaScaduta = () => {
        aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
        return inviaErrore(
          reply,
          401,
          'SFIDA_NON_VALIDA',
          'Verifica scaduta o non valida: accedi di nuovo con email e password',
        );
      };
      const token = leggiCookieSfida(req);
      if (!token) return sfidaScaduta();
      const hash = hashToken(token);
      const sfida = await leggiSfidaDueFattori(db, hash);
      if (!sfida) return sfidaScaduta();

      if (!(await verificaCodice(db, chiaveDueFattori, sfida.utenteId, req.body.codice))) {
        await tentativoFallitoSfida(db, hash, sfida, TENTATIVI_CODICE);
        await auditAccesso(db, {
          azione: 'due_fattori_fallito',
          utenteId: sfida.utenteId,
          ...metadatiRichiesta(req),
        });
        return codiceNonValido(reply);
      }
      // Una sfida apre una sola sessione, anche con due richieste concorrenti.
      if (!(await eliminaSfidaDueFattori(db, hash))) return sfidaScaduta();
      aggiungiCookie(reply, COOKIE_SFIDA_SCADUTO);
      return completaAccesso(req, reply, sfida.utenteId);
    },
  );

  app.post(
    '/auth/2fa/disattiva',
    {
      schema: {
        tags: ['auth'],
        summary: 'Disattiva la 2FA (non consentito a chi ha un ruolo che la richiede)',
        security: [{ sessione: [] }],
        body: schemaCodiceDueFattori,
        response: {
          204: z.null().describe('2FA disattivata'),
          400: schemaErrore,
          401: schemaErrore,
          409: schemaErrore,
          422: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const utente = await utenteSessione(auth, req, reply);
      if (!utente) return reply;
      const s = await stato(db, utente.id);
      if (!s.attiva) {
        return inviaErrore(
          reply,
          409,
          'DUE_FATTORI_NON_ATTIVA',
          'La verifica in due passaggi non è attiva',
        );
      }
      if (s.richiesta) {
        return inviaErrore(
          reply,
          422,
          'DUE_FATTORI_OBBLIGATORIA',
          'Con il ruolo di Amministratore o Consulente la verifica in due passaggi è obbligatoria',
        );
      }
      if (!(await verificaCodice(db, chiaveDueFattori, utente.id, req.body.codice))) {
        return codiceNonValido(reply);
      }
      await eliminaDueFattori(db, utente.id);
      await auditAccesso(db, {
        azione: 'due_fattori_disattivata',
        utenteId: utente.id,
        ...metadatiRichiesta(req),
      });
      return reply.code(204).send(null);
    },
  );

  // F-130: nuovi codici di backup con un codice valido (TOTP o backup): i precedenti non valgono più.
  app.post(
    '/auth/2fa/codici-backup',
    {
      schema: {
        tags: ['auth'],
        summary: 'Genera nuovi codici di backup (i precedenti smettono di valere)',
        security: [{ sessione: [] }],
        body: schemaCodiceDueFattori,
        response: {
          200: schemaCodiciBackup,
          400: schemaErrore,
          401: schemaErrore,
          409: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const utente = await utenteSessione(auth, req, reply);
      if (!utente) return reply;
      if (!(await stato(db, utente.id)).attiva) {
        return inviaErrore(
          reply,
          409,
          'DUE_FATTORI_NON_ATTIVA',
          'La verifica in due passaggi non è attiva',
        );
      }
      if (!(await verificaCodice(db, chiaveDueFattori, utente.id, req.body.codice))) {
        return codiceNonValido(reply);
      }
      const codiciBackup = generaCodiciBackup();
      await sostituisciCodiciBackup(db, utente.id, codiciBackup.map(hashCodiceBackup));
      await auditAccesso(db, {
        azione: 'due_fattori_codici_rigenerati',
        utenteId: utente.id,
        ...metadatiRichiesta(req),
      });
      return reply.send({ codiciBackup });
    },
  );
}
