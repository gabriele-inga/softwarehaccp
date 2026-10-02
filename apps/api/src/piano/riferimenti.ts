/**
 * Riferimenti normativi (F-065, docs/06): catalogo del tenant vuoto di default (Q-001) e
 * associazioni. Lettura con `piano` o `config_registri` in lettura; catalogo modificabile con
 * `piano` in scrittura. Le sezioni si collegano solo nella bozza del piano, i modelli di
 * registro con `config_registri` gestione, le fasi (F-061) come le sezioni; i CCP/CP con F-063.
 */
import {
  audit,
  creaRiferimento,
  elencoRiferimenti,
  eliminaRiferimento,
  fasePerId,
  leggiModello,
  leggiPiano,
  leggiRiferimento,
  leggiVersionePiano,
  modificaRiferimento,
  riferimentiDi,
  sezionePerId,
  sostituisciCollegamenti,
  withTenant,
  type Db,
  type RigaRiferimento,
  type Tx,
} from '@haccp/db';
import {
  can,
  schemaCollegamenti,
  schemaDatiRiferimento,
  schemaElencoRiferimenti,
  schemaEntitaRiferita,
  schemaErrore,
  schemaModificaRiferimento,
  schemaParametriTenant,
  schemaRiferimento,
  type EntitaRiferibile,
  type Riferimento,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const CAMPI = ['titolo', 'estremi', 'articolo', 'url', 'note'] as const;

export const riferimentoPubblico = (r: RigaRiferimento): Riferimento => ({
  id: r.id,
  titolo: r.titolo,
  estremi: r.estremi,
  articolo: r.articolo,
  url: r.url,
  note: r.note,
});

function richiediLettura(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'piano', 'lettura', s) || can(ctx, 'config_registri', 'lettura', s),
  );
  if (!puo) richiedi(ctx, 'piano', 'lettura');
}

/**
 * Verifica che l'entità esista e che chi chiede possa modificarne i collegamenti; restituisce
 * la sede (per l'audit).
 */
async function entitaModificabile(
  tx: Tx,
  ctx: ContestoRichiesta,
  tipo: EntitaRiferibile,
  id: string,
): Promise<string | null> {
  if (tipo === 'piano_sezione' || tipo === 'fase_processo') {
    const s = tipo === 'piano_sezione' ? await sezionePerId(tx, id) : await fasePerId(tx, id);
    const v = s ? await leggiVersionePiano(tx, s.versioneId) : null;
    const p = v ? await leggiPiano(tx, v.pianoId) : null;
    if (!s || !v || !p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
    richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
    if (v.stato !== 'bozza') {
      throw new ErroreApi(
        409,
        'VERSIONE_NON_MODIFICABILE',
        'Il piano si modifica solo nella versione in bozza',
      );
    }
    return p.sedeId;
  }
  if (tipo === 'modello_registro') {
    richiedi(ctx, 'config_registri', 'gestione');
    if (!(await leggiModello(tx, id))) throw nonTrovato();
    return null;
  }
  throw new ErroreApi(
    422,
    'TIPO_NON_DISPONIBILE',
    'I punti critici del piano non sono ancora disponibili',
  );
}

export function rotteRiferimenti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = z.object({ tenantId: z.uuid(), riferimentoId: z.uuid() });

  app.get(
    '/riferimenti',
    {
      schema: {
        tags: ['piano'],
        summary: 'Catalogo dei riferimenti normativi del tenant (vuoto di default)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoRiferimenti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLettura(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) => elencoRiferimenti(tx));
      return { riferimenti: righe.map(riferimentoPubblico) };
    },
  );

  app.post(
    '/riferimenti',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuovo riferimento normativo',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiRiferimento,
        response: { 201: schemaRiferimento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const riga = await creaRiferimento(tx, {
          tenantId: ctx.tenantId,
          titolo: b.titolo,
          estremi: b.estremi ?? null,
          articolo: b.articolo ?? null,
          url: b.url ?? null,
          note: b.note ?? null,
        });
        const p = riferimentoPubblico(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'riferimento_normativo',
          entitaId: riga.id,
          dopo: Object.fromEntries(CAMPI.map((k) => [k, p[k]])),
        });
        return p;
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/riferimenti/:riferimentoId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica un riferimento normativo',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaModificaRiferimento,
        response: { 200: schemaRiferimento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiRiferimento(tx, req.params.riferimentoId);
        if (!prima) throw nonTrovato();
        const campi = Object.fromEntries(
          CAMPI.flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        const dopo = await modificaRiferimento(tx, prima.id, campi);
        if (!dopo) throw nonTrovato();
        const [p, d] = [riferimentoPubblico(prima), riferimentoPubblico(dopo)];
        const cambiati = CAMPI.filter((k) => p[k] !== d[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'riferimento_normativo',
            entitaId: prima.id,
            prima: Object.fromEntries(cambiati.map((k) => [k, p[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, d[k]])),
          });
        }
        return d;
      });
    },
  );

  app.delete(
    '/riferimenti/:riferimentoId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Elimina un riferimento e le sue associazioni',
        security: [{ sessione: [] }],
        params: parametri,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRiferimento(tx, req.params.riferimentoId);
        if (!r) throw nonTrovato();
        await eliminaRiferimento(tx, r.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'riferimento_normativo',
          entitaId: r.id,
          prima: riferimentoPubblico(r),
        });
      });
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/riferimenti/collegamenti',
    {
      schema: {
        tags: ['piano'],
        summary: 'Riferimenti collegati a una sezione, fase, CCP/CP o modello di registro',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaEntitaRiferita,
        response: { 200: schemaElencoRiferimenti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLettura(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        riferimentiDi(tx, req.query.entitaTipo, req.query.entitaId),
      );
      return { riferimenti: righe.map(riferimentoPubblico) };
    },
  );

  app.put(
    '/riferimenti/collegamenti',
    {
      schema: {
        tags: ['piano'],
        summary: 'Sostituisce i riferimenti collegati a un’entità',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaCollegamenti,
        response: { 200: schemaElencoRiferimenti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const sedeId = await entitaModificabile(tx, ctx, b.entitaTipo, b.entitaId);
        for (const id of b.riferimenti) {
          if (!(await leggiRiferimento(tx, id))) {
            throw new ErroreApi(422, 'RIFERIMENTO_NON_VALIDO', 'Riferimento inesistente');
          }
        }
        const prima = await sostituisciCollegamenti(tx, {
          tenantId: ctx.tenantId,
          entitaTipo: b.entitaTipo,
          entitaId: b.entitaId,
          riferimenti: b.riferimenti,
        });
        if (JSON.stringify([...prima].sort()) !== JSON.stringify([...b.riferimenti].sort())) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: b.entitaTipo,
            entitaId: b.entitaId,
            sedeId,
            prima: { riferimenti: prima },
            dopo: { riferimenti: b.riferimenti },
          });
        }
        const righe = await riferimentiDi(tx, b.entitaTipo, b.entitaId);
        return { riferimenti: righe.map(riferimentoPubblico) };
      });
    },
  );
}
