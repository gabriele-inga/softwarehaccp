/**
 * Iscrizione alle notifiche Web Push dal profilo (F-094, corsia B; docs/06): globale per
 * l'utente, come le preferenze delle notifiche. Il server dà la chiave pubblica VAPID (assente
 * = push non configurate) e salva endpoint e chiavi del browser; il worker invia solo ai servizi
 * push dei browser (`SERVIZI_PUSH`). Le notifiche arrivano dalle aziende con la funzione
 * `notifiche_push` e una regola con il canale push.
 */
import { fromNodeHeaders } from 'better-auth/node';
import {
  eliminaSottoscrizionePush,
  salvaSottoscrizionePush,
  sottoscrizioniPush,
  withUtente,
  type Db,
} from '@haccp/db';
import {
  schemaDisiscrizionePush,
  schemaErrore,
  schemaIscrizionePush,
  schemaStatoPush,
  type StatoPush,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { inviaErrore } from '../errori.js';

/** Iscrizioni per utente (un browser per dispositivo): un limite tecnico contro gli abusi. */
export const ISCRIZIONI_PUSH_MAX = 20;

export function rottePush(
  istanza: FastifyInstance,
  { db, auth, chiavePubblicaPush }: { db: Db; auth: Auth; chiavePubblicaPush?: string },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const errori = { 401: schemaErrore, 409: schemaErrore, 422: schemaErrore };
  const utente = async (headers: Parameters<typeof fromNodeHeaders>[0]) =>
    (await auth.api.getSession({ headers: fromNodeHeaders(headers) }))?.user.id ?? null;

  const stato = (utenteId: string): Promise<StatoPush> =>
    withUtente(db, utenteId, async (tx) => ({
      chiavePubblica: chiavePubblicaPush ?? null,
      dispositivi: (await sottoscrizioniPush(tx, utenteId)).map((s) => ({
        id: s.id,
        endpoint: s.endpoint,
        dispositivo: s.dispositivo,
        creataIl: s.creataIl.toISOString(),
        ultimoInvioIl: s.ultimoInvioIl?.toISOString() ?? null,
      })),
    }));

  app.get(
    '/me/push',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Chiave pubblica VAPID e dispositivi iscritti alle notifiche push',
        security: [{ sessione: [] }],
        response: { 200: schemaStatoPush, ...errori },
      },
    },
    async (req, reply) => {
      const id = await utente(req.headers);
      if (!id) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      return reply.send(await stato(id));
    },
  );

  app.post(
    '/me/push/iscrizioni',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Iscrive questo browser alle notifiche push',
        security: [{ sessione: [] }],
        body: schemaIscrizionePush,
        response: { 200: schemaStatoPush, ...errori },
      },
    },
    async (req, reply) => {
      const id = await utente(req.headers);
      if (!id) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      if (!chiavePubblicaPush)
        return inviaErrore(
          reply,
          409,
          'PUSH_NON_CONFIGURATE',
          'Le notifiche push non sono configurate su questo server',
        );
      const b = req.body;
      const salvata = await withUtente(db, id, async (tx) => {
        const esistenti = await sottoscrizioniPush(tx, id);
        const nuova = !esistenti.some((s) => s.endpoint === b.endpoint);
        if (nuova && esistenti.length >= ISCRIZIONI_PUSH_MAX) return false;
        await salvaSottoscrizionePush(tx, id, {
          endpoint: b.endpoint,
          p256dh: b.keys.p256dh,
          auth: b.keys.auth,
          dispositivo: b.dispositivo || null,
        });
        return true;
      });
      if (!salvata)
        return inviaErrore(
          reply,
          422,
          'TROPPI_DISPOSITIVI',
          `Al massimo ${String(ISCRIZIONI_PUSH_MAX)} dispositivi: disattiva le notifiche push su uno che non usi più`,
        );
      return reply.send(await stato(id));
    },
  );

  app.post(
    '/me/push/disiscrizione',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Toglie un dispositivo dalle notifiche push (anche già tolto: nessun errore)',
        security: [{ sessione: [] }],
        body: schemaDisiscrizionePush,
        response: { 200: schemaStatoPush, ...errori },
      },
    },
    async (req, reply) => {
      const id = await utente(req.headers);
      if (!id) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      await withUtente(db, id, (tx) => eliminaSottoscrizionePush(tx, id, req.body.endpoint));
      return reply.send(await stato(id));
    },
  );
}
