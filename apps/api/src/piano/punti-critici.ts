/**
 * Punti critici del piano (F-063, docs/06): CCP/CP/altro scelti dal consulente, con limiti
 * critici, monitoraggio, azioni, verifiche e responsabile come testo del consulente. Il
 * `codice` (unico nella versione, stabile tra le versioni) collega i punti di controllo
 * operativi. Solo nella bozza; audit su ogni modifica.
 */
import {
  audit,
  creaPuntoCritico,
  eliminaPuntoCritico,
  fasePerId,
  modificaPuntoCritico,
  pericoloPerId,
  puntiCollegatiPerCodice,
  puntiCriticiVersione,
  puntoCriticoPerId,
  withTenant,
  type Db,
  type RigaPuntoCritico,
  type Tx,
} from '@haccp/db';
import {
  schemaDatiPuntoCritico,
  schemaErrore,
  schemaPuntoCritico,
  TIPI_PUNTO_CRITICO,
  type DatiPuntoCritico,
  type PuntoCritico,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb } from '../tenant/ambito.js';
import { bozzaModificabile } from './rotte.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const parametriVersione = z.object({ tenantId: z.uuid(), versioneId: z.uuid() });
const parametriPunto = parametriVersione.extend({ puntoCriticoId: z.uuid() });
const CAMPI = [
  'faseId',
  'pericoloId',
  'tipo',
  'codice',
  'limitiCritici',
  'monitoraggio',
  'azioniCorrettive',
  'verifiche',
  'responsabile',
] as const;

export const puntoCriticoPubblico = (p: RigaPuntoCritico, collegati: number): PuntoCritico => ({
  id: p.id,
  faseId: p.faseId,
  pericoloId: p.pericoloId,
  tipo: z.enum(TIPI_PUNTO_CRITICO).parse(p.tipo),
  codice: p.codice,
  limitiCritici: p.limitiCritici,
  monitoraggio: p.monitoraggio,
  azioniCorrettive: p.azioniCorrettive,
  verifiche: p.verifiche,
  responsabile: p.responsabile,
  puntiCollegati: collegati,
});

/** Punti critici della versione con i punti di controllo collegati per codice. */
export async function puntiCriticiConCollegati(
  tx: Tx,
  versioneId: string,
  sedeId: string | null,
): Promise<PuntoCritico[]> {
  const righe = await puntiCriticiVersione(tx, versioneId);
  const n = await puntiCollegatiPerCodice(
    tx,
    righe.map((r) => r.codice),
    sedeId,
  );
  return righe.map((r) => puntoCriticoPubblico(r, n.get(r.codice) ?? 0));
}

async function controllaRiferimenti(tx: Tx, versioneId: string, b: Partial<DatiPuntoCritico>) {
  if (b.faseId) {
    const f = await fasePerId(tx, b.faseId);
    if (f?.versioneId !== versioneId) {
      throw new ErroreApi(422, 'FASE_NON_VALIDA', 'La fase non è di questa versione del piano');
    }
  }
  if (b.pericoloId) {
    const p = await pericoloPerId(tx, b.pericoloId);
    if (p?.versioneId !== versioneId) {
      throw new ErroreApi(422, 'PERICOLO_NON_VALIDO', 'Il pericolo non è di questa versione');
    }
  }
}

const codiceDuplicato = () =>
  new ErroreApi(409, 'CODICE_DUPLICATO', 'Un punto critico con questo codice esiste già');

export function rottePuntiCritici(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.post(
    '/versioni/:versioneId/punti-critici',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuovo punto critico (tipo scelto dal consulente, codice stabile)',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaDatiPuntoCritico,
        response: { 201: schemaPuntoCritico, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        await controllaRiferimenti(tx, v.id, b);
        const riga = await creaPuntoCritico(tx, {
          tenantId: ctx.tenantId,
          versioneId: v.id,
          faseId: b.faseId,
          pericoloId: b.pericoloId ?? null,
          tipo: b.tipo,
          codice: b.codice,
          limitiCritici: b.limitiCritici ?? null,
          monitoraggio: b.monitoraggio ?? null,
          azioniCorrettive: b.azioniCorrettive ?? null,
          verifiche: b.verifiche ?? null,
          responsabile: b.responsabile ?? null,
        });
        if (!riga) throw codiceDuplicato();
        const n = await puntiCollegatiPerCodice(tx, [riga.codice], p.sedeId);
        const pubblico = puntoCriticoPubblico(riga, n.get(riga.codice) ?? 0);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'punto_critico',
          entitaId: riga.id,
          sedeId: p.sedeId,
          dopo: Object.fromEntries(CAMPI.map((k) => [k, pubblico[k]])),
        });
        return pubblico;
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/versioni/:versioneId/punti-critici/:puntoCriticoId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica un punto critico',
        security: [{ sessione: [] }],
        params: parametriPunto,
        body: schemaDatiPuntoCritico.partial(),
        response: { 200: schemaPuntoCritico, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const prima = await puntoCriticoPerId(tx, req.params.puntoCriticoId);
        if (prima?.versioneId !== v.id) throw nonTrovato();
        await controllaRiferimenti(tx, v.id, b);
        if (b.codice && b.codice !== prima.codice) {
          const esistenti = await puntiCriticiVersione(tx, v.id);
          if (esistenti.some((x) => x.codice === b.codice)) throw codiceDuplicato();
        }
        const campi = Object.fromEntries(
          CAMPI.flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        const dopo = await modificaPuntoCritico(tx, prima.id, campi);
        if (!dopo) throw nonTrovato();
        const n = await puntiCollegatiPerCodice(tx, [prima.codice, dopo.codice], p.sedeId);
        const [x, y] = [
          puntoCriticoPubblico(prima, n.get(prima.codice) ?? 0),
          puntoCriticoPubblico(dopo, n.get(dopo.codice) ?? 0),
        ];
        const cambiati = CAMPI.filter((k) => x[k] !== y[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'punto_critico',
            entitaId: prima.id,
            sedeId: p.sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, x[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, y[k]])),
          });
        }
        return y;
      });
    },
  );

  app.delete(
    '/versioni/:versioneId/punti-critici/:puntoCriticoId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Elimina un punto critico (i punti di controllo restano, con il loro codice)',
        security: [{ sessione: [] }],
        params: parametriPunto,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const r = await puntoCriticoPerId(tx, req.params.puntoCriticoId);
        if (r?.versioneId !== v.id) throw nonTrovato();
        await eliminaPuntoCritico(tx, r.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'punto_critico',
          entitaId: r.id,
          sedeId: p.sedeId,
          prima: { codice: r.codice, tipo: r.tipo, faseId: r.faseId },
        });
      });
      return reply.code(204).send(null);
    },
  );
}
