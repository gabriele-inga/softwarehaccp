/**
 * Riferimenti normativi (F-065, docs/06): catalogo del tenant vuoto di default (Q-001) e
 * associazioni. Lettura con `piano` o `config_registri` in lettura; catalogo modificabile con
 * `piano` in scrittura. Le sezioni si collegano solo nella bozza del piano, i modelli di
 * registro con `config_registri` gestione, fasi (F-061) e punti critici (F-063) come le sezioni.
 * F-105: data di ultima verifica e catalogo di piattaforma (lettura come il catalogo, importazione
 * con `piano` in scrittura; le voci già importate non si duplicano né si sovrascrivono).
 */
import {
  audit,
  creaRiferimento,
  elencoRiferimenti,
  eliminaRiferimento,
  fasePerId,
  importaRiferimenti,
  leggiModello,
  leggiPiano,
  leggiRiferimento,
  leggiVersionePiano,
  modificaRiferimento,
  puntoCriticoPerId,
  riferimentiDaCatalogo,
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
  CATALOGO_RIFERIMENTI,
  schemaCatalogoRiferimenti,
  schemaCollegamenti,
  schemaDatiRiferimento,
  schemaElencoRiferimenti,
  schemaEntitaRiferita,
  schemaErrore,
  schemaEsitoImportaCatalogo,
  schemaImportaCatalogo,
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
const CAMPI = ['titolo', 'estremi', 'articolo', 'url', 'note', 'verificatoIl'] as const;

export const riferimentoPubblico = (r: RigaRiferimento): Riferimento => ({
  id: r.id,
  titolo: r.titolo,
  estremi: r.estremi,
  articolo: r.articolo,
  url: r.url,
  note: r.note,
  verificatoIl: r.verificatoIl,
  codiceCatalogo: r.codiceCatalogo,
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
  if (tipo !== 'modello_registro') {
    const s =
      tipo === 'piano_sezione'
        ? await sezionePerId(tx, id)
        : tipo === 'fase_processo'
          ? await fasePerId(tx, id)
          : await puntoCriticoPerId(tx, id);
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
  richiedi(ctx, 'config_registri', 'gestione');
  if (!(await leggiModello(tx, id))) throw nonTrovato();
  return null;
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
          verificatoIl: b.verificatoIl ?? null,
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

  app.get(
    '/riferimenti/catalogo-piattaforma',
    {
      schema: {
        tags: ['piano'],
        summary: 'Catalogo di piattaforma dei riferimenti normativi, importabile (F-105)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaCatalogoRiferimenti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLettura(ctx);
      const importati = await withTenant(db, contestoDb(ctx), (tx) => riferimentiDaCatalogo(tx));
      return {
        voci: CATALOGO_RIFERIMENTI.map((v) => ({
          ...v,
          note: v.note === '' ? null : v.note,
          importatoId: importati.get(v.codice) ?? null,
        })),
      };
    },
  );

  app.post(
    '/riferimenti/catalogo-piattaforma/importa',
    {
      schema: {
        tags: ['piano'],
        summary: 'Importa voci del catalogo di piattaforma nel catalogo del tenant (F-105)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaImportaCatalogo,
        response: { 200: schemaEsitoImportaCatalogo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'piano', 'scrittura');
      const perCodice = new Map(CATALOGO_RIFERIMENTI.map((v) => [v.codice, v]));
      const voci = req.body.codici.map((c) => {
        const v = perCodice.get(c);
        if (!v)
          throw new ErroreApi(422, 'VOCE_CATALOGO_NON_VALIDA', 'Voce del catalogo inesistente');
        return v;
      });
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const nuove = await importaRiferimenti(
          tx,
          ctx.tenantId,
          voci.map((v) => ({
            titolo: v.titolo,
            estremi: v.estremi,
            articolo: v.articolo,
            url: v.url,
            note: v.note === '' ? null : v.note,
            verificatoIl: v.verificatoIl,
            codiceCatalogo: v.codice,
          })),
        );
        for (const riga of nuove) {
          const p = riferimentoPubblico(riga);
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'riferimento_normativo',
            entitaId: riga.id,
            dopo: {
              ...Object.fromEntries(CAMPI.map((k) => [k, p[k]])),
              codiceCatalogo: p.codiceCatalogo,
            },
          });
        }
        return {
          importati: nuove.length,
          giaPresenti: voci.length - nuove.length,
          riferimenti: nuove.map(riferimentoPubblico),
        };
      });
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
