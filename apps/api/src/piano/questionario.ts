/**
 * F-153: bozza del piano dalle risposte al questionario (logica in `@haccp/shared`). Solo su una
 * versione in bozza senza fasi; compila solo le sezioni vuote o mancanti, mai sovrascrive.
 * Audit su ogni fase e sezione creata o compilata.
 */
import {
  audit,
  creaFase,
  creaSezione,
  fasiVersione,
  modificaSezione,
  sezioniVersione,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  bozzaDaQuestionario,
  schemaErrore,
  schemaEsitoQuestionario,
  schemaQuestionarioPiano,
  titoloSezionePartenza,
  type EsitoQuestionario,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb } from '../tenant/ambito.js';
import { bozzaModificabile } from './rotte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 409: schemaErrore };

export function rotteQuestionarioPiano(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/versioni/:versioneId/questionario',
    {
      schema: {
        tags: ['piano'],
        summary: 'Prepara la bozza del piano dalle risposte al questionario (fasi e sezioni vuote)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), versioneId: z.uuid() }),
        body: schemaQuestionarioPiano,
        response: { 201: schemaEsitoQuestionario, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const bozza = bozzaDaQuestionario(req.body);
      const esito = await withTenant(
        db,
        contestoDb(ctx),
        async (tx): Promise<EsitoQuestionario> => {
          const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
          if ((await fasiVersione(tx, v.id)).length > 0) {
            throw new ErroreApi(
              409,
              'FASI_GIA_PRESENTI',
              'Il questionario si usa su una bozza senza fasi di processo',
            );
          }
          // Fasi in fila, ognuna preceduta dalla precedente (si modificano poi nel diagramma).
          let precedente: string | null = null;
          for (const [ordine, nome] of bozza.fasi.entries()) {
            const f = await creaFase(tx, {
              tenantId: ctx.tenantId,
              versioneId: v.id,
              codice: null,
              nome,
              descrizione: null,
              ordine,
              fasiPrecedenti: precedente ? [precedente] : [],
            });
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'fase_processo',
              entitaId: f.id,
              sedeId: p.sedeId,
              dopo: { pianoId: p.id, nome, origine: 'questionario' },
            });
            precedente = f.id;
          }
          const sezioni = await sezioniVersione(tx, v.id);
          let ordine = Math.max(-1, ...sezioni.map((s) => s.ordine)) + 1;
          const compilate: string[] = [];
          const saltate: string[] = [];
          for (const [chiave, contenuto] of Object.entries(bozza.sezioni)) {
            const s = sezioni.find((x) => x.chiave === chiave);
            if (s && s.contenuto.trim() !== '') {
              saltate.push(chiave);
              continue;
            }
            const riga = s
              ? await modificaSezione(tx, s.id, { contenuto })
              : await creaSezione(tx, {
                  tenantId: ctx.tenantId,
                  versioneId: v.id,
                  chiave,
                  titolo: titoloSezionePartenza(chiave),
                  contenuto,
                  ordine: ordine++,
                });
            if (!riga) continue;
            await audit(tx, contestoAudit(ctx), {
              azione: s ? 'modifica' : 'crea',
              entitaTipo: 'piano_sezione',
              entitaId: riga.id,
              sedeId: p.sedeId,
              ...(s ? { prima: { contenuto: s.contenuto } } : {}),
              dopo: { pianoId: p.id, versione: v.numero, contenuto, origine: 'questionario' },
            });
            compilate.push(chiave);
          }
          return { fasi: bozza.fasi.length, sezioniCompilate: compilate, sezioniSaltate: saltate };
        },
      );
      return reply.code(201).send(esito);
    },
  );
}
