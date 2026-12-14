/**
 * Revisioni del piano (F-064, docs/06): nuova revisione = copia profonda della versione
 * approvata (o dell'ultima); bozza → in approvazione → approvata/rifiutata con la firma di chi
 * ha `piano` con il flag A; all'approvazione snapshot immutabile e hash, la precedente
 * approvata diventa `superata`. Confronto tra due versioni. Audit di ogni transizione.
 */
import {
  aggiornaVersionePiano,
  audit,
  copiaContenutoVersione,
  creaVersionePiano,
  impostaVersioneCorrente,
  leggiFirma,
  leggiPiano,
  leggiVersionePiano,
  nomiUtenti,
  versioniPiano,
  withTenant,
  type Db,
  type RigaPianoVersione,
  type Tx,
} from '@haccp/db';
import {
  can,
  confrontaSnapshot,
  schemaConfrontoPiano,
  schemaEsitoPiano,
  schemaErrore,
  schemaNuovaRevisione,
  schemaProdottiVersionePiano,
  schemaSnapshotPiano,
  schemaVersioniPiano,
  schemaVoceVersionePiano,
  STATI_VERSIONE_PIANO,
  type SnapshotPiano,
  type VoceVersionePiano,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { hashCanonico } from '../firme/servizio.js';
import { snapshotPiano } from './snapshot.js';
import { soloVersioneInVigore, versioneLeggibile } from './in-vigore.js';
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
const parametriPiano = z.object({ tenantId: z.uuid(), pianoId: z.uuid() });
const parametriVersione = z.object({ tenantId: z.uuid(), versioneId: z.uuid() });

export async function versioniPubbliche(
  tx: Tx,
  righe: readonly RigaPianoVersione[],
): Promise<VoceVersionePiano[]> {
  const nomi = await nomiUtenti(
    tx,
    righe.flatMap((r) => (r.approvataDa ? [r.approvataDa] : [])),
  );
  return righe.map((r) => ({
    id: r.id,
    numero: r.numero,
    stato: z.enum(STATI_VERSIONE_PIANO).parse(r.stato),
    noteRevisione: r.noteRevisione,
    notaRifiuto: r.notaRifiuto,
    inviataIl: r.inviataIl?.toISOString() ?? null,
    approvataIl: r.approvataIl?.toISOString() ?? null,
    approvataDa: r.approvataDa ? (nomi.get(r.approvataDa) ?? '') : null,
    hashSnapshot: r.hashSnapshot,
  }));
}

/** Versione e piano visibili a chi chiede (404 altrimenti). */
async function versioneVisibile(tx: Tx, ctx: ContestoRichiesta, versioneId: string) {
  const v = await leggiVersionePiano(tx, versioneId);
  const p = v ? await leggiPiano(tx, v.pianoId) : null;
  if (!v || !p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
  // F-332: per il Dipendente esiste solo la versione in vigore.
  if (!versioneLeggibile(ctx, v)) throw nonTrovato();
  return { v, p };
}

const statoErrato = (msg: string) => new ErroreApi(409, 'STATO_NON_VALIDO', msg);

/** Contenuto per il confronto: lo snapshot congelato se c'è, altrimenti quello attuale. */
async function contenuto(tx: Tx, v: RigaPianoVersione): Promise<SnapshotPiano> {
  if (v.snapshot) return schemaSnapshotPiano.parse(v.snapshot);
  const s = await snapshotPiano(tx, v.id);
  if (!s) throw nonTrovato();
  return s;
}

export function rotteRevisioni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/piani/:pianoId/versioni',
    {
      schema: {
        tags: ['piano'],
        summary: 'Versioni del piano, dalla più recente',
        security: [{ sessione: [] }],
        params: parametriPiano,
        response: { 200: schemaVersioniPiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await leggiPiano(tx, req.params.pianoId);
        if (!p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
        const versioni = (await versioniPiano(tx, p.id)).filter((x) => versioneLeggibile(ctx, x));
        return { versioni: await versioniPubbliche(tx, versioni) };
      });
    },
  );

  app.post(
    '/piani/:pianoId/versioni',
    {
      schema: {
        tags: ['piano'],
        summary: 'Nuova revisione: copia della versione approvata (o dell’ultima) in bozza',
        security: [{ sessione: [] }],
        params: parametriPiano,
        body: schemaNuovaRevisione,
        response: { 201: schemaVoceVersionePiano, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await leggiPiano(tx, req.params.pianoId);
        if (!p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
        richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
        const versioni = await versioniPiano(tx, p.id);
        if (versioni.some((v) => v.stato === 'bozza' || v.stato === 'in_approvazione')) {
          throw new ErroreApi(409, 'REVISIONE_APERTA', 'C’è già una revisione in corso');
        }
        const base = versioni.find((v) => v.stato === 'approvata') ?? versioni[0];
        const nuova = await creaVersionePiano(tx, {
          tenantId: ctx.tenantId,
          pianoId: p.id,
          numero: Math.max(0, ...versioni.map((v) => v.numero)) + 1,
          noteRevisione: req.body.note ?? null,
        });
        if (base) await copiaContenutoVersione(tx, ctx.tenantId, base.id, nuova.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'piano_versione',
          entitaId: nuova.id,
          sedeId: p.sedeId,
          dopo: { pianoId: p.id, numero: nuova.numero, copiaDi: base?.numero ?? null },
        });
        const [pubblica] = await versioniPubbliche(tx, [nuova]);
        if (!pubblica) throw nonTrovato();
        return pubblica;
      });
      return reply.code(201).send(r);
    },
  );

  for (const [percorso, da, a, summary] of [
    ['invia', 'bozza', 'in_approvazione', 'Invia la bozza in approvazione'],
    ['ritira', 'in_approvazione', 'bozza', 'Riporta in bozza una versione in approvazione'],
  ] as const) {
    app.post(
      `/versioni/:versioneId/${percorso}`,
      {
        schema: {
          tags: ['piano'],
          summary,
          security: [{ sessione: [] }],
          params: parametriVersione,
          body: schemaNuovaRevisione.optional(),
          response: { 200: schemaVoceVersionePiano, ...errori },
        },
      },
      async (req) => {
        const ctx = contesto(req);
        return withTenant(db, contestoDb(ctx), async (tx) => {
          const { v, p } = await versioneVisibile(tx, ctx, req.params.versioneId);
          richiedi(ctx, 'piano', 'scrittura', p.sedeId ?? undefined);
          if (v.stato !== da) throw statoErrato(`La versione non è ${da.replace('_', ' ')}`);
          const note = req.body?.note;
          const dopo = await aggiornaVersionePiano(tx, v.id, {
            stato: a,
            inviataIl: a === 'in_approvazione' ? new Date() : null,
            ...(note === undefined ? {} : { noteRevisione: note }),
          });
          if (!dopo) throw nonTrovato();
          await audit(tx, contestoAudit(ctx), {
            azione: percorso,
            entitaTipo: 'piano_versione',
            entitaId: v.id,
            sedeId: p.sedeId,
            prima: { stato: v.stato },
            dopo: { stato: a, numero: v.numero, note: dopo.noteRevisione },
          });
          const [pubblica] = await versioniPubbliche(tx, [dopo]);
          if (!pubblica) throw nonTrovato();
          return pubblica;
        });
      },
    );
  }

  app.post(
    '/versioni/:versioneId/esito',
    {
      schema: {
        tags: ['piano'],
        summary: 'Approva o rifiuta (con motivo) una versione in approvazione, con la firma',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaEsitoPiano,
        response: { 200: schemaVoceVersionePiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { esito, firmaId, nota } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await versioneVisibile(tx, ctx, req.params.versioneId);
        richiedi(ctx, 'piano', 'approvazione', p.sedeId ?? undefined);
        if (v.stato !== 'in_approvazione') throw statoErrato('La versione non è in approvazione');
        const snapshot = await snapshotPiano(tx, v.id);
        const f = await leggiFirma(tx, firmaId);
        const azione = esito === 'approvata' ? 'approva' : 'rifiuta';
        if (
          !snapshot ||
          f?.entitaTipo !== 'piano_versione' ||
          f.entitaId !== v.id ||
          f.azione !== azione ||
          f.utenteId !== ctx.userId ||
          f.hashContenuto !== hashCanonico(snapshot)
        ) {
          throw new ErroreApi(422, 'FIRMA_OBBLIGATORIA', 'Serve la tua firma sulla versione');
        }
        const precedenti = (await versioniPiano(tx, p.id)).filter(
          (x) => x.stato === 'approvata' && x.id !== v.id,
        );
        let dopo: RigaPianoVersione | null;
        if (esito === 'approvata') {
          for (const x of precedenti) await aggiornaVersionePiano(tx, x.id, { stato: 'superata' });
          dopo = await aggiornaVersionePiano(tx, v.id, {
            stato: 'approvata',
            snapshot,
            hashSnapshot: hashCanonico(snapshot),
            approvataIl: new Date(),
            approvataDa: ctx.userId,
            firmaId: f.id,
          });
          await impostaVersioneCorrente(tx, p.id, v.id);
        } else {
          dopo = await aggiornaVersionePiano(tx, v.id, {
            stato: 'rifiutata',
            notaRifiuto: nota?.trim() ?? null,
            firmaId: f.id,
          });
        }
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: azione,
          entitaTipo: 'piano_versione',
          entitaId: v.id,
          sedeId: p.sedeId,
          prima: { stato: v.stato },
          dopo: {
            stato: dopo.stato,
            numero: v.numero,
            firmaId: f.id,
            hashSnapshot: dopo.hashSnapshot,
            superate: precedenti.map((x) => x.numero),
            nota: dopo.notaRifiuto,
          },
        });
        const [pubblica] = await versioniPubbliche(tx, [dopo]);
        if (!pubblica) throw nonTrovato();
        return pubblica;
      });
    },
  );

  app.get(
    '/piani/:pianoId/confronto',
    {
      schema: {
        tags: ['piano'],
        summary: 'Confronto tra due versioni: voci aggiunte, modificate e rimosse',
        security: [{ sessione: [] }],
        params: parametriPiano,
        querystring: z.object({ da: z.uuid(), a: z.uuid() }),
        response: { 200: schemaConfrontoPiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await leggiPiano(tx, req.params.pianoId);
        if (!p || !can(ctx, 'piano', 'lettura', p.sedeId ?? undefined)) throw nonTrovato();
        // F-332: il Dipendente vede una sola versione: non c'è nulla da confrontare.
        if (soloVersioneInVigore(ctx)) throw nonTrovato();
        const versioni = await versioniPiano(tx, p.id);
        const da = versioni.find((v) => v.id === req.query.da);
        const a = versioni.find((v) => v.id === req.query.a);
        if (!da || !a) throw nonTrovato();
        return {
          da: { id: da.id, numero: da.numero },
          a: { id: a.id, numero: a.numero },
          ...confrontaSnapshot(await contenuto(tx, da), await contenuto(tx, a)),
        };
      });
    },
  );
  app.get(
    '/versioni/:versioneId/prodotti',
    {
      schema: {
        tags: ['piano'],
        summary:
          'Schede dei prodotti finiti della versione: congelate se approvata, altrimenti attuali',
        security: [{ sessione: [] }],
        params: parametriVersione,
        response: { 200: schemaProdottiVersionePiano, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { v } = await versioneVisibile(tx, ctx, req.params.versioneId);
        const s = await contenuto(tx, v);
        // F-330: le versioni approvate prima di F-330 non hanno i prodotti nello snapshot.
        return { congelati: v.snapshot !== null, prodotti: s.prodotti ?? null };
      });
    },
  );
}
