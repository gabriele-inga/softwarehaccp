/**
 * F-071: preferenze personali delle notifiche (globali, per tutte le aziende dell'utente) e
 * disiscrizione dal digest con il link dell'email (rotta pubblica: il token vale solo per questo).
 */
import { fromNodeHeaders } from 'better-auth/node';
import {
  disiscriviDigest,
  leggiDigest,
  preferenzeUtente,
  salvaDigest,
  salvaPreferenze,
  withUtente,
  type Db,
} from '@haccp/db';
import {
  ORA_DIGEST_PREDEFINITA,
  schemaDisiscrizione,
  schemaErrore,
  schemaPreferenzeNotifiche,
  type PreferenzeNotifiche,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Auth } from '../auth/auth.js';
import { inviaErrore } from '../errori.js';

export function rottePreferenzeNotifiche(
  istanza: FastifyInstance,
  { db, auth }: { db: Db; auth: Auth },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  const leggi = (utenteId: string): Promise<PreferenzeNotifiche> =>
    withUtente(db, utenteId, async (tx) => {
      const d = await leggiDigest(tx, utenteId);
      const p = await preferenzeUtente(tx, utenteId);
      return {
        digest: { attivo: d?.attivo ?? true, ora: d?.ora ?? ORA_DIGEST_PREDEFINITA },
        spente: p
          .filter((x) => !x.attiva)
          .map((x) => ({ evento: x.evento, canale: x.canale })) as PreferenzeNotifiche['spente'],
      };
    });

  app.get(
    '/me/preferenze-notifiche',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Preferenze personali delle notifiche (email e digest)',
        security: [{ sessione: [] }],
        response: { 200: schemaPreferenzeNotifiche, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      return reply.send(await leggi(sessione.user.id));
    },
  );

  app.put(
    '/me/preferenze-notifiche',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Salva le preferenze personali delle notifiche',
        security: [{ sessione: [] }],
        body: schemaPreferenzeNotifiche,
        response: { 200: schemaPreferenzeNotifiche, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const utenteId = sessione.user.id;
      const b = req.body;
      const uniche = new Map(b.spente.map((s) => [`${s.evento}|${s.canale}`, s]));
      await withUtente(db, utenteId, async (tx) => {
        await salvaDigest(tx, utenteId, { attivo: b.digest.attivo, ora: b.digest.ora });
        await salvaPreferenze(
          tx,
          utenteId,
          [...uniche.values()].map((s) => ({ ...s, attiva: false })),
        );
      });
      return reply.send(await leggi(utenteId));
    },
  );

  app.post(
    '/disiscrizione-digest',
    {
      schema: {
        tags: ['notifiche'],
        summary: 'Spegne il digest giornaliero dal link dell’email (senza accesso)',
        body: schemaDisiscrizione,
        response: { 204: z.null(), 404: schemaErrore },
      },
    },
    async (req, reply) => {
      if (!(await disiscriviDigest(db, req.body.token)))
        return inviaErrore(reply, 404, 'NON_TROVATO', 'Collegamento non valido');
      return reply.code(204).send(null);
    },
  );
}
