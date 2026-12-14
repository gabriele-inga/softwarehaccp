/**
 * Piano HACCP (F-060, docs/06): piani aziendali o di sede con versioni e sezioni in markdown
 * sanitizzato. Il contenuto si modifica solo nella versione in `bozza` (409 altrimenti); il
 * workflow di revisione e approvazione arriva con F-064. Audit su ogni modifica.
 */
import { randomUUID } from 'node:crypto';
import {
  audit,
  collegamentiDi,
  creaPiano,
  creaSezione,
  elencoPiani,
  elencoRiferimenti,
  fasiVersione,
  pericoliVersione,
  eliminaSezione,
  leggiPiano,
  leggiSede,
  leggiSezione,
  leggiVersionePiano,
  modificaSezione,
  modificaTitoloPiano,
  sezioniVersione,
  versioniPiano,
  withTenant,
  type Db,
  type RigaPiano,
  type RigaPianoSezione,
  type RigaPianoVersione,
  type Tx,
} from '@haccp/db';
import {
  can,
  schemaDettaglioPiano,
  schemaElencoPianiHaccp,
  schemaErrore,
  schemaModificaSezione,
  schemaNuovaSezione,
  schemaNuovoPiano,
  schemaOrdineSezioni,
  schemaParametriTenant,
  schemaPianoHaccp,
  schemaSezionePiano,
  SEZIONI_PIANO_PARTENZA,
  STATI_VERSIONE_PIANO,
  type PianoHaccp,
  type SezionePiano,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { fasePubblica } from './fasi.js';
import { matriceCorrente, pericoloPubblico } from './pericoli.js';
import { puntiCriticiConCollegati } from './punti-critici.js';
import { versioniPubbliche } from './revisioni.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { soloVersioneInVigore, versioneLeggibile } from './in-vigore.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const parametriPiano = z.object({ tenantId: z.uuid(), pianoId: z.uuid() });
const parametriVersione = z.object({ tenantId: z.uuid(), versioneId: z.uuid() });
const parametriSezione = parametriVersione.extend({ sezioneId: z.uuid() });

/** Un piano di sede si vede con `piano` in lettura su quella sede; un aziendale con quello aziendale. */
const visibile = (ctx: ContestoRichiesta, p: RigaPiano) =>
  can(ctx, 'piano', 'lettura', p.sedeId ?? undefined);

function pianoPubblico(p: RigaPiano, v: RigaPianoVersione | null): PianoHaccp {
  return {
    id: p.id,
    sedeId: p.sedeId,
    titolo: p.titolo,
    versione: v
      ? { id: v.id, numero: v.numero, stato: z.enum(STATI_VERSIONE_PIANO).parse(v.stato) }
      : null,
  };
}

const sezionePubblica = (s: RigaPianoSezione): SezionePiano => ({
  id: s.id,
  chiave: s.chiave,
  titolo: s.titolo,
  contenuto: s.contenuto,
  ordine: s.ordine,
});

/** F-062: pericoli con il valore della matrice attuale. */
async function pericoliConValore(tx: Tx, versioneId: string) {
  const m = await matriceCorrente(tx);
  return (await pericoliVersione(tx, versioneId)).map((p) => pericoloPubblico(p, m));
}

/** F-065: sezioni con i riferimenti normativi collegati. */
async function sezioniConRiferimenti(tx: Tx, versioneId: string): Promise<SezionePiano[]> {
  const sezioni = await sezioniVersione(tx, versioneId);
  const collegamenti = await collegamentiDi(
    tx,
    'piano_sezione',
    sezioni.map((s) => s.id),
  );
  const catalogo = collegamenti.length > 0 ? await elencoRiferimenti(tx) : [];
  return sezioni.map((s) => ({
    ...sezionePubblica(s),
    riferimenti: collegamenti
      .filter((c) => c.entitaId === s.id)
      .flatMap((c) => {
        const r = catalogo.find((x) => x.id === c.riferimentoId);
        return r ? [{ id: r.id, titolo: r.titolo, estremi: r.estremi }] : [];
      }),
  }));
}

/** Versione in bozza del piano visibile, modificabile da chi ha `piano` in scrittura. */
export async function bozzaModificabile(tx: Tx, ctx: ContestoRichiesta, versioneId: string) {
  const v = await leggiVersionePiano(tx, versioneId);
  const p = v ? await leggiPiano(tx, v.pianoId) : null;
  if (!v || !p || !visibile(ctx, p)) throw nonTrovato();
  richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
  if (v.stato !== 'bozza') {
    throw new ErroreApi(
      409,
      'VERSIONE_NON_MODIFICABILE',
      'Il piano si modifica solo nella versione in bozza',
    );
  }
  return { v, p };
}

export function rottePianoHaccp(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/piani',
    {
      schema: {
        tags: ['piano'],
        summary: 'Piani HACCP visibili (aziendali e delle proprie sedi)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoPianiHaccp, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const nessuno =
        !can(ctx, 'piano', 'lettura') &&
        (ctx.sedi === '*' || !ctx.sedi.some((s) => can(ctx, 'piano', 'lettura', s)));
      if (nessuno) richiedi(ctx, 'piano', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const piani = (await elencoPiani(tx)).filter((p) => visibile(ctx, p));
        const risultato: PianoHaccp[] = [];
        for (const p of piani) {
          // F-332: il Dipendente vede solo i piani con una versione in vigore, e quella.
          if (soloVersioneInVigore(ctx)) {
            const v = (await versioniPiano(tx, p.id)).find((x) => x.stato === 'approvata');
            if (v) risultato.push(pianoPubblico(p, v));
            continue;
          }
          const v = p.versioneCorrenteId
            ? await leggiVersionePiano(tx, p.versioneCorrenteId)
            : null;
          risultato.push(pianoPubblico(p, v));
        }
        return { piani: risultato };
      });
    },
  );

  app.post(
    '/piani',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuovo piano: versione 1 in bozza con le sezioni di partenza (solo titoli)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNuovoPiano,
        response: { 201: schemaPianoHaccp, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const sedeId = req.body.sedeId ?? null;
      richiedi(ctx, 'piano', 'scrittura', sedeId ?? undefined);
      const p = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (sedeId && !(await leggiSede(tx, sedeId))) throw nonTrovato();
        const { piano, versione } = await creaPiano(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          titolo: req.body.titolo,
          sezioni: SEZIONI_PIANO_PARTENZA,
        });
        const pubblico = pianoPubblico(piano, versione);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'piano',
          entitaId: piano.id,
          sedeId,
          dopo: { titolo: piano.titolo, sedeId, versione: 1 },
        });
        return pubblico;
      });
      return reply.code(201).send(p);
    },
  );

  app.get(
    '/piani/:pianoId',
    {
      schema: {
        tags: ['piano'],
        summary:
          'Piano con una versione (la più recente, o quella indicata) e il suo contenuto, con le versioni',
        security: [{ sessione: [] }],
        params: parametriPiano,
        querystring: z.object({ versione: z.uuid().optional() }),
        response: { 200: schemaDettaglioPiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await leggiPiano(tx, req.params.pianoId);
        if (!p || !visibile(ctx, p)) throw nonTrovato();
        // F-332: il Dipendente non vede bozze né versioni passate; senza in vigore, niente.
        const versioni = (await versioniPiano(tx, p.id)).filter((x) => versioneLeggibile(ctx, x));
        if (soloVersioneInVigore(ctx) && versioni.length === 0) throw nonTrovato();
        const v = req.query.versione
          ? (versioni.find((x) => x.id === req.query.versione) ?? null)
          : (versioni[0] ?? null);
        if (req.query.versione && !v) throw nonTrovato();
        return {
          versioni: await versioniPubbliche(tx, versioni),
          versioneInVigoreId: versioni.find((x) => x.stato === 'approvata')?.id ?? null,
          piano: pianoPubblico(p, v),
          sezioni: v ? await sezioniConRiferimenti(tx, v.id) : [],
          fasi: v ? (await fasiVersione(tx, v.id)).map(fasePubblica) : [],
          diagrammaFileId: v?.diagrammaFileId ?? null,
          pericoli: v ? await pericoliConValore(tx, v.id) : [],
          puntiCritici: v ? await puntiCriticiConCollegati(tx, v.id, p.sedeId) : [],
          modificabile:
            v?.stato === 'bozza' && can(ctx, 'piano', 'scrittura', p.sedeId ?? undefined),
        };
      });
    },
  );

  app.patch(
    '/piani/:pianoId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Rinomina il piano',
        security: [{ sessione: [] }],
        params: parametriPiano,
        body: z.object({ titolo: z.string().trim().min(1).max(160) }),
        response: { 200: schemaPianoHaccp, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await leggiPiano(tx, req.params.pianoId);
        if (!p || !visibile(ctx, p)) throw nonTrovato();
        richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
        const d = await modificaTitoloPiano(tx, p.id, req.body.titolo);
        if (!d) throw nonTrovato();
        if (d.titolo !== p.titolo) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'piano',
            entitaId: p.id,
            sedeId: p.sedeId,
            prima: { titolo: p.titolo },
            dopo: { titolo: d.titolo },
          });
        }
        const v = d.versioneCorrenteId ? await leggiVersionePiano(tx, d.versioneCorrenteId) : null;
        return pianoPubblico(d, v);
      });
    },
  );

  app.post(
    '/versioni/:versioneId/sezioni',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuova sezione in fondo alla bozza',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaNuovaSezione,
        response: { 201: schemaSezionePiano, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const s = await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const esistenti = await sezioniVersione(tx, v.id);
        const nuova = await creaSezione(tx, {
          tenantId: ctx.tenantId,
          versioneId: v.id,
          chiave: `sezione_${randomUUID().slice(0, 8)}`,
          titolo: req.body.titolo,
          contenuto: req.body.contenuto ?? '',
          ordine: Math.max(-1, ...esistenti.map((x) => x.ordine)) + 1,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'piano_sezione',
          entitaId: nuova.id,
          sedeId: p.sedeId,
          dopo: { pianoId: p.id, versione: v.numero, titolo: nuova.titolo },
        });
        return sezionePubblica(nuova);
      });
      return reply.code(201).send(s);
    },
  );

  app.patch(
    '/versioni/:versioneId/sezioni/:sezioneId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Modifica titolo o contenuto (markdown sanitizzato) di una sezione',
        security: [{ sessione: [] }],
        params: parametriSezione,
        body: schemaModificaSezione,
        response: { 200: schemaSezionePiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const prima = await leggiSezione(tx, req.params.sezioneId, v.id);
        if (!prima) throw nonTrovato();
        const dopo = await modificaSezione(tx, prima.id, {
          ...(req.body.titolo === undefined ? {} : { titolo: req.body.titolo }),
          ...(req.body.contenuto === undefined ? {} : { contenuto: req.body.contenuto }),
        });
        if (!dopo) throw nonTrovato();
        const cambiati = (['titolo', 'contenuto'] as const).filter((k) => prima[k] !== dopo[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'piano_sezione',
            entitaId: prima.id,
            sedeId: p.sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
          });
        }
        return sezionePubblica(dopo);
      });
    },
  );

  app.delete(
    '/versioni/:versioneId/sezioni/:sezioneId',
    {
      schema: {
        tags: ['piano'],
        summary: 'Elimina una sezione della bozza',
        security: [{ sessione: [] }],
        params: parametriSezione,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const s = await leggiSezione(tx, req.params.sezioneId, v.id);
        if (!s) throw nonTrovato();
        await eliminaSezione(tx, s.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'piano_sezione',
          entitaId: s.id,
          sedeId: p.sedeId,
          prima: { titolo: s.titolo, contenuto: s.contenuto },
        });
      });
      return reply.code(204).send(null);
    },
  );

  app.put(
    '/versioni/:versioneId/sezioni/ordine',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuovo ordine delle sezioni (tutte, nell’ordine voluto)',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaOrdineSezioni,
        response: { 200: z.object({ sezioni: z.array(schemaSezionePiano) }), ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const esistenti = await sezioniVersione(tx, v.id);
        const ordine = req.body.ordine;
        if (
          ordine.length !== esistenti.length ||
          new Set(ordine).size !== ordine.length ||
          !esistenti.every((s) => ordine.includes(s.id))
        ) {
          throw new ErroreApi(422, 'ORDINE_NON_VALIDO', 'Indica tutte le sezioni una volta');
        }
        for (const [i, id] of ordine.entries()) await modificaSezione(tx, id, { ordine: i });
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'piano_versione',
          entitaId: v.id,
          sedeId: p.sedeId,
          prima: { ordine: esistenti.map((s) => s.id) },
          dopo: { ordine },
        });
        return { sezioni: (await sezioniVersione(tx, v.id)).map(sezionePubblica) };
      });
    },
  );
}
