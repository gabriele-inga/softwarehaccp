/**
 * F-246: ricerca globale (Ctrl+K). `GET /t/:tenantId/ricerca?q=` cerca in tutte le fonti
 * registrate (`fonti.ts`) che l'utente può leggere, dentro `withTenant` (RLS di tenant e sede),
 * al massimo `RICERCA_LIMITE_PER_TIPO` risultati per tipo. Sola lettura: niente audit.
 * Limite di frequenza per utente (parametro tecnico, non HACCP): la palette fa una richiesta
 * ogni pausa di digitazione, non a ogni tasto.
 */
import { withTenant, type Db } from '@haccp/db';
import {
  RICERCA_LIMITE_PER_TIPO,
  schemaErrore,
  schemaFiltriRicerca,
  schemaParametriTenant,
  schemaRisultatiRicerca,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { Limitatore, type Limite } from '../sicurezza.js';
import { contesto, contestoDb } from '../tenant/ambito.js';
import { FONTI_RICERCA, type FonteRicerca } from './fonti.js';

/** Ricerche al massimo per utente in un minuto (parametro tecnico). */
export const LIMITE_RICERCHE: Limite = { massimo: 60, finestraSecondi: 60 };

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 429: schemaErrore };

export function rotteRicerca(
  istanza: FastifyInstance,
  {
    db,
    limitatore = new Limitatore(),
    limite = LIMITE_RICERCHE,
    fonti = FONTI_RICERCA,
  }: { db: Db; limitatore?: Limitatore; limite?: Limite; fonti?: readonly FonteRicerca[] },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/ricerca',
    {
      schema: {
        tags: ['ricerca'],
        summary:
          'Ricerca globale: lotti, preparazioni, ricette, materie prime, fornitori, documenti, non conformità, punti di controllo, persone',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriRicerca,
        response: { 200: schemaRisultatiRicerca, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const attesa = limitatore.consuma(`ricerca:${ctx.userId}`, limite);
      if (attesa !== null) {
        void reply.header('retry-after', String(attesa));
        throw new ErroreApi(429, 'TROPPE_RICHIESTE', 'Troppe ricerche: riprova tra poco', {
          riprovaTraSecondi: attesa,
        });
      }
      const q = req.query.q;
      const risultati = await withTenant(db, contestoDb(ctx), async (tx) => {
        const elenchi = [];
        // In sequenza: una sola transazione (e connessione) per richiesta.
        for (const fonte of fonti) {
          const righe = await fonte.cerca(tx, ctx, q, RICERCA_LIMITE_PER_TIPO);
          elenchi.push(
            ...righe.slice(0, RICERCA_LIMITE_PER_TIPO).map((r) => ({ ...r, tipo: fonte.tipo })),
          );
        }
        return elenchi;
      });
      return { risultati };
    },
  );
}
