/**
 * Anagrafica azienda (F-017, docs/06 "Azienda, sedi, persone"): creazione (chi crea diventa
 * Amministratore), lettura e modifica. Creazione e modifiche nell'audit log del tenant.
 */
import { randomUUID } from 'node:crypto';
import {
  audit,
  creaAzienda,
  leggiAzienda,
  leggiFile,
  modificaAzienda,
  withTenant,
  type Db,
  type RigaAzienda,
} from '@haccp/db';
import {
  schemaAzienda,
  schemaErrore,
  schemaModificaAzienda,
  schemaNuovaAzienda,
  schemaParametriTenant,
} from '@haccp/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { ErroreApi, inviaErrore } from '../errori.js';
import { metadatiRichiesta } from '../richiesta.js';
import { contesto, contestoDb, richiedi } from '../tenant/ambito.js';

/** Tipi di immagine ammessi come logo (sottoinsieme dei file ammessi, F-012). */
const TIPI_LOGO = new Set(['image/png', 'image/jpeg', 'image/webp']);

const CAMPI = [
  'ragioneSociale',
  'piva',
  'codiceFiscale',
  'tipologiaAttivita',
  'logoFileId',
] as const;

/** Solo i campi cambiati, per l'audit (prima/dopo). */
function differenze(prima: RigaAzienda, dopo: RigaAzienda) {
  const cambiati = CAMPI.filter((k) => prima[k] !== dopo[k]);
  return {
    prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
    dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
  };
}

/** Rotta fuori dall'ambito tenant (l'azienda ancora non esiste). */
export function rotteCreazioneAzienda(
  istanza: FastifyInstance,
  { db, auth }: { db: Db; auth: Auth },
): void {
  istanza.withTypeProvider<ZodTypeProvider>().post(
    '/tenant',
    {
      schema: {
        tags: ['azienda'],
        summary: "Crea un'azienda: chi la crea ne diventa Amministratore",
        security: [{ sessione: [] }],
        body: schemaNuovaAzienda,
        response: { 201: schemaAzienda, 400: schemaErrore, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const id = randomUUID();
      const ctx = { tenantId: id, userId: sessione.user.id, sedi: '*' as const };
      const { ragioneSociale, piva, codiceFiscale, tipologiaAttivita } = req.body;
      const campi = {
        ragioneSociale,
        piva: piva ?? null,
        codiceFiscale: codiceFiscale ?? null,
        tipologiaAttivita: tipologiaAttivita ?? null,
      };
      const riga = await withTenant(db, ctx, async (tx) => {
        const creata = await creaAzienda(tx, id, sessione.user.id, campi);
        await audit(
          tx,
          { ...ctx, ...metadatiRichiesta(req) },
          {
            azione: 'crea',
            entitaTipo: 'azienda',
            entitaId: id,
            dopo: campi,
          },
        );
        return creata;
      });
      return reply.code(201).send(riga);
    },
  );
}

/** Rotte da registrare dentro `ambitoTenant`. */
export function rotteAzienda(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/azienda',
    {
      schema: {
        tags: ['azienda'],
        summary: "Anagrafica dell'azienda",
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaAzienda, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      const riga = await withTenant(db, contestoDb(ctx), (tx) => leggiAzienda(tx, ctx.tenantId));
      if (!riga) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
      return riga;
    },
  );

  app.patch(
    '/azienda',
    {
      schema: {
        tags: ['azienda'],
        summary: "Modifica l'anagrafica (ragione sociale, P.IVA, CF, tipologia, logo)",
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModificaAzienda,
        response: {
          200: schemaAzienda,
          400: schemaErrore,
          403: schemaErrore,
          404: schemaErrore,
          422: schemaErrore,
        },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'gestione');
      const campi = Object.fromEntries(
        Object.entries(req.body).filter(([, v]) => v !== undefined),
      ) as Partial<Record<(typeof CAMPI)[number], string | null>> & { ragioneSociale?: string };
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (campi.logoFileId) {
          const f = await leggiFile(tx, campi.logoFileId);
          if (f?.stato !== 'caricato' || !TIPI_LOGO.has(f.mime)) {
            throw new ErroreApi(
              422,
              'LOGO_NON_VALIDO',
              'Il logo deve essere un’immagine PNG, JPEG o WebP già caricata',
            );
          }
        }
        const esito = await modificaAzienda(tx, ctx.tenantId, campi);
        if (!esito) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        const diff = differenze(esito.prima, esito.dopo);
        if (Object.keys(diff.dopo).length > 0) {
          await audit(
            tx,
            { ...contestoDb(ctx), ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId },
            { azione: 'modifica', entitaTipo: 'azienda', entitaId: ctx.tenantId, ...diff },
          );
        }
        return esito.dopo;
      });
    },
  );
}
