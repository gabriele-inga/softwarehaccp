/** Firme (F-035, docs/06): `POST /firme` con ri-autenticazione e verifica dell'hash. */
import { leggiFirma, nomiUtenti, withTenant, type Db, type RigaFirma } from '@haccp/db';
import {
  schemaErrore,
  schemaFirma,
  schemaNuovaFirma,
  schemaVerificaFirma,
  type EntitaFirmabile,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { metadatiRichiesta } from '../richiesta.js';
import { contesto, contestoDb, richiedi } from '../tenant/ambito.js';
import { contenutoFirmabile, firmaEntita, hashCanonico, riautentica } from './servizio.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

export function firmaPubblica(f: RigaFirma, nome: string) {
  return {
    id: f.id,
    entitaTipo: f.entitaTipo as EntitaFirmabile,
    entitaId: f.entitaId,
    azione: f.azione as 'approva' | 'chiude' | 'conferma',
    utente: { id: f.utenteId, nome },
    firmataIl: f.firmataIl.toISOString(),
    metodo: f.metodo as 'conferma_autenticata' | 'grafometrica',
    hashContenuto: f.hashContenuto,
    immagineFileId: f.immagineFileId,
  };
}

export function rotteFirme(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/firme',
    {
      schema: {
        tags: ['firme'],
        summary: 'Firma elettronica semplice di un contenuto (richiede la password)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid() }),
        body: schemaNuovaFirma,
        response: { 201: schemaFirma, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      await riautentica(db, ctx.userId, b.password);
      const { ip, userAgent } = metadatiRichiesta(req);
      const risposta = await withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await firmaEntita(tx, ctx, { ...b, ip, userAgent });
        const nomi = await nomiUtenti(tx, [f.utenteId]);
        return firmaPubblica(f, nomi.get(f.utenteId) ?? '');
      });
      return reply.code(201).send(risposta);
    },
  );

  app.get(
    '/firme/:firmaId/verifica',
    {
      schema: {
        tags: ['firme'],
        summary: 'Il contenuto attuale corrisponde a quello firmato?',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), firmaId: z.uuid() }),
        response: { 200: schemaVerificaFirma, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await leggiFirma(tx, req.params.firmaId);
        if (!f) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const c = await contenutoFirmabile(tx, f.entitaTipo as EntitaFirmabile, f.entitaId);
        if (!c) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        richiedi(ctx, c.funzionalita, 'lettura', c.sedeId);
        const hashAttuale = hashCanonico(c.contenuto);
        return {
          valida: hashAttuale === f.hashContenuto,
          hashFirmato: f.hashContenuto,
          hashAttuale,
        };
      });
    },
  );
}
