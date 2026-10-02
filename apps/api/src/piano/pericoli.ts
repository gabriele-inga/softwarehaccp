/**
 * Analisi dei pericoli (F-062, docs/06): matrice del rischio del tenant (configurata dal
 * consulente, Q-003) e pericoli per fase nella bozza del piano. Il sistema mostra il valore
 * della matrice e non classifica i CCP/CP. Audit su ogni modifica.
 */
import {
  audit,
  creaPericolo,
  eliminaPericolo,
  fasePerId,
  leggiMatrice,
  modificaPericolo,
  pericoloPerId,
  salvaMatrice,
  withTenant,
  type Db,
  type RigaPericolo,
  type Tx,
} from '@haccp/db';
import {
  can,
  CATEGORIE_PERICOLO,
  schemaDatiPericolo,
  schemaErrore,
  schemaMatriceRischio,
  schemaMatriceSalvata,
  schemaParametriTenant,
  schemaPericolo,
  valutaMatrice,
  type MatriceRischio,
  type Pericolo,
  type Valutazione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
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
const parametriPericolo = parametriVersione.extend({ pericoloId: z.uuid() });

export async function matriceCorrente(tx: Tx): Promise<MatriceRischio | null> {
  const m = await leggiMatrice(tx);
  if (!m) return null;
  return schemaMatriceRischio.parse({
    nome: m.nome,
    assi: m.assi,
    operazione: m.operazione,
    soglie: m.soglie,
  });
}

export function pericoloPubblico(p: RigaPericolo, m: MatriceRischio | null): Pericolo {
  const valutazione = z.record(z.string(), z.number().int()).parse(p.valutazione);
  return {
    id: p.id,
    faseId: p.faseId,
    categoria: z.enum(CATEGORIE_PERICOLO).parse(p.categoria),
    descrizione: p.descrizione,
    valutazione,
    esito: m ? valutaMatrice(m, valutazione) : null,
    significativo: p.significativo,
    misureControllo: p.misureControllo,
  };
}

/** I livelli scelti devono esistere sugli assi della matrice (422 altrimenti). */
function controllaValutazione(m: MatriceRischio | null, v: Valutazione) {
  if (Object.keys(v).length === 0) return;
  const valida =
    m !== null &&
    Object.entries(v).every(([k, x]) =>
      m.assi.some((a) => a.chiave === k && a.livelli.some((l) => l.valore === x)),
    );
  if (!valida) {
    throw new ErroreApi(422, 'VALUTAZIONE_NON_VALIDA', 'Livelli non presenti nella matrice');
  }
}

export function rottePericoli(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/matrice-rischio',
    {
      schema: {
        tags: ['piano'],
        summary: 'Matrice del rischio del tenant (null finché il consulente non la definisce)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaMatriceSalvata, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
      if (!sedi.some((s) => can(ctx, 'piano', 'lettura', s))) richiedi(ctx, 'piano', 'lettura');
      return { matrice: await withTenant(db, contestoDb(ctx), (tx) => matriceCorrente(tx)) };
    },
  );

  app.put(
    '/matrice-rischio',
    {
      schema: {
        tags: ['piano'],
        summary: 'Definisce o modifica la matrice del rischio',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaMatriceRischio,
        response: { 200: schemaMatriceSalvata, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await matriceCorrente(tx);
        await salvaMatrice(tx, { tenantId: ctx.tenantId, ...b });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'matrice_rischio',
          entitaId: ctx.tenantId,
          prima,
          dopo: b,
        });
        return { matrice: b };
      });
    },
  );

  app.post(
    '/versioni/:versioneId/pericoli',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuovo pericolo di una fase (valutazione sulla matrice, nessuna classificazione)',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaDatiPericolo,
        response: { 201: schemaPericolo, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const fase = await fasePerId(tx, b.faseId);
        if (fase?.versioneId !== v.id) {
          throw new ErroreApi(422, 'FASE_NON_VALIDA', 'La fase non è di questa versione del piano');
        }
        const m = await matriceCorrente(tx);
        controllaValutazione(m, b.valutazione ?? {});
        const riga = await creaPericolo(tx, {
          tenantId: ctx.tenantId,
          versioneId: v.id,
          faseId: b.faseId,
          categoria: b.categoria,
          descrizione: b.descrizione,
          valutazione: b.valutazione ?? {},
          significativo: b.significativo ?? false,
          misureControllo: b.misureControllo ?? null,
        });
        const pubblico = pericoloPubblico(riga, m);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'pericolo',
          entitaId: riga.id,
          sedeId: p.sedeId,
          dopo: { ...pubblico, esito: undefined },
        });
        return pubblico;
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/versioni/:versioneId/pericoli/:pericoloId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica un pericolo',
        security: [{ sessione: [] }],
        params: parametriPericolo,
        body: schemaDatiPericolo.partial(),
        response: { 200: schemaPericolo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const prima = await pericoloPerId(tx, req.params.pericoloId);
        if (prima?.versioneId !== v.id) throw nonTrovato();
        if (b.faseId) {
          const fase = await fasePerId(tx, b.faseId);
          if (fase?.versioneId !== v.id) {
            throw new ErroreApi(422, 'FASE_NON_VALIDA', 'La fase non è di questa versione');
          }
        }
        const m = await matriceCorrente(tx);
        if (b.valutazione) controllaValutazione(m, b.valutazione);
        const dopo = await modificaPericolo(tx, prima.id, {
          ...(b.faseId === undefined ? {} : { faseId: b.faseId }),
          ...(b.categoria === undefined ? {} : { categoria: b.categoria }),
          ...(b.descrizione === undefined ? {} : { descrizione: b.descrizione }),
          ...(b.valutazione === undefined ? {} : { valutazione: b.valutazione }),
          ...(b.significativo === undefined ? {} : { significativo: b.significativo }),
          ...(b.misureControllo === undefined ? {} : { misureControllo: b.misureControllo }),
        });
        if (!dopo) throw nonTrovato();
        const [x, y] = [pericoloPubblico(prima, m), pericoloPubblico(dopo, m)];
        const chiavi = (
          [
            'faseId',
            'categoria',
            'descrizione',
            'valutazione',
            'significativo',
            'misureControllo',
          ] as const
        ).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]));
        if (chiavi.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'pericolo',
            entitaId: prima.id,
            sedeId: p.sedeId,
            prima: Object.fromEntries(chiavi.map((k) => [k, x[k]])),
            dopo: Object.fromEntries(chiavi.map((k) => [k, y[k]])),
          });
        }
        return y;
      });
    },
  );

  app.delete(
    '/versioni/:versioneId/pericoli/:pericoloId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Elimina un pericolo',
        security: [{ sessione: [] }],
        params: parametriPericolo,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const r = await pericoloPerId(tx, req.params.pericoloId);
        if (r?.versioneId !== v.id) throw nonTrovato();
        await eliminaPericolo(tx, r.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'pericolo',
          entitaId: r.id,
          sedeId: p.sedeId,
          prima: { categoria: r.categoria, descrizione: r.descrizione, faseId: r.faseId },
        });
      });
      return reply.code(204).send(null);
    },
  );
}
