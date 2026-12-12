/**
 * F-244: registro di simulazioni di richiamo, ritiri (B2B) e richiami al consumatore della sede
 * (docs/06). Lettura con `registri` in lettura; apertura e chiusura con l'approvazione su
 * `registri`. All'apertura si salva l'albero di tracciabilità (F-206); ritiro e richiamo bloccano
 * i lotti coinvolti (il richiamo porta i lotti prodotti a `richiamato`), una voce di audit per
 * lotto. La simulazione non blocca nulla e misura il tempo fino alla chiusura.
 */
import {
  audit,
  bloccaLottiCoinvolti,
  chiudiRichiamo,
  creaRichiamo,
  elencoRichiami,
  impostaLottiBloccati,
  leggiRichiamo,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaRichiamo,
} from '@haccp/db';
import {
  schemaAlberoTracciabilita,
  schemaChiusuraRichiamo,
  schemaDatiRichiamo,
  schemaDettaglioRichiamo,
  schemaElencoRichiami,
  schemaErrore,
  schemaParametriSede,
  type TipoRichiamo,
  type VoceRichiamo,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { tracciabilita } from './tracciabilita.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const NOMI_TIPO: Record<TipoRichiamo, string> = {
  simulazione: 'Simulazione di richiamo',
  ritiro: 'Ritiro',
  richiamo: 'Richiamo',
};

function voce(r: RigaRichiamo, nomi: Map<string, string>): VoceRichiamo {
  return {
    id: r.id,
    tipo: r.tipo as TipoRichiamo,
    origineTipo: r.lottoId ? 'materia' : 'produzione',
    origineCodice: r.origineCodice,
    motivo: r.motivo,
    lottiBloccati: r.lottiBloccati,
    apertoIl: r.apertoIl.toISOString(),
    apertoDa: nomi.get(r.apertoDa) ?? '',
    chiusoIl: r.chiusoIl?.toISOString() ?? null,
    chiusoDa: r.chiusoDa ? (nomi.get(r.chiusoDa) ?? '') : null,
    esito: r.esito,
    durataSecondi: r.chiusoIl
      ? Math.max(0, Math.round((r.chiusoIl.getTime() - r.apertoIl.getTime()) / 1000))
      : null,
  };
}

const utentiDi = (righe: RigaRichiamo[]) =>
  righe.flatMap((r) => (r.chiusoDa ? [r.apertoDa, r.chiusoDa] : [r.apertoDa]));

export function rotteRichiami(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRichiamo = schemaParametriSede.extend({ richiamoId: z.uuid() });

  app.get(
    '/sedi/:sedeId/richiami',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registro di simulazioni, ritiri e richiami della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoRichiami, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoRichiami(tx, sedeId);
        const nomi = await nomiUtenti(tx, utentiDi(righe));
        return { richiami: righe.map((r) => voce(r, nomi)) };
      });
    },
  );

  app.get(
    '/sedi/:sedeId/richiami/:richiamoId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Richiamo con l’albero di tracciabilità salvato all’apertura',
        security: [{ sessione: [] }],
        params: parametriRichiamo,
        response: { 200: schemaDettaglioRichiamo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, richiamoId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRichiamo(tx, sedeId, richiamoId);
        if (!r) throw nonTrovato();
        const nomi = await nomiUtenti(tx, utentiDi([r]));
        return { ...voce(r, nomi), albero: schemaAlberoTracciabilita.parse(r.albero) };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/richiami',
    {
      schema: {
        tags: ['lotti'],
        summary:
          'Apre una simulazione, un ritiro o un richiamo (ritiro e richiamo bloccano i lotti)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiRichiamo,
        response: { 201: schemaDettaglioRichiamo, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'approvazione', sedeId);
      const d = req.body;
      const risultato = await withTenant(db, contestoDb(ctx), async (tx) => {
        const albero = await tracciabilita(tx, sedeId, {
          lottoId: d.lottoId,
          lottoProduzioneId: d.lottoProduzioneId,
          direzione: 'auto',
        });
        const r = await creaRichiamo(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          tipo: d.tipo,
          lottoId: d.lottoId ?? null,
          lottoProduzioneId: d.lottoProduzioneId ?? null,
          origineCodice: albero.origine.codice,
          motivo: d.motivo,
          albero,
          apertoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'richiamo',
          entitaId: r.id,
          sedeId,
          dopo: { tipo: d.tipo, origine: albero.origine.codice, motivo: d.motivo },
        });
        let bloccati = 0;
        if (d.tipo !== 'simulazione') {
          const motivo = `${NOMI_TIPO[d.tipo]}: ${d.motivo}`.slice(0, 500);
          const lotti = albero.riepilogo.lotti;
          const b = await bloccaLottiCoinvolti(
            tx,
            sedeId,
            {
              lotti: lotti.filter((l) => l.tipo === 'materia').map((l) => l.id),
              produzioni: lotti.filter((l) => l.tipo === 'produzione').map((l) => l.id),
            },
            {
              utenteId: ctx.userId,
              motivo,
              statoProduzione: d.tipo === 'richiamo' ? 'richiamato' : 'bloccato',
            },
          );
          for (const l of b.lotti)
            await audit(tx, contestoAudit(ctx), {
              azione: 'blocca',
              entitaTipo: 'lotto',
              entitaId: l.id,
              sedeId,
              prima: { bloccato: false },
              dopo: { bloccato: true, codice: l.codice, richiamoId: r.id },
              motivo,
            });
          for (const p of b.produzioni)
            await audit(tx, contestoAudit(ctx), {
              azione: 'blocca',
              entitaTipo: 'lotto_produzione',
              entitaId: p.id,
              sedeId,
              dopo: { stato: p.stato, codice: p.codice, richiamoId: r.id },
              motivo,
            });
          bloccati = b.lotti.length + b.produzioni.length;
          await impostaLottiBloccati(tx, r.id, bloccati);
        }
        const nomi = await nomiUtenti(tx, [ctx.userId]);
        return { ...voce({ ...r, lottiBloccati: bloccati }, nomi), albero };
      });
      return reply.code(201).send(risultato);
    },
  );

  app.post(
    '/sedi/:sedeId/richiami/:richiamoId/chiusura',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Chiude il richiamo con l’esito (ferma il cronometro della simulazione)',
        security: [{ sessione: [] }],
        params: parametriRichiamo,
        body: schemaChiusuraRichiamo,
        response: { 200: schemaDettaglioRichiamo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, richiamoId } = req.params;
      richiedi(ctx, 'registri', 'approvazione', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiRichiamo(tx, sedeId, richiamoId);
        if (!prima) throw nonTrovato();
        const r = await chiudiRichiamo(tx, sedeId, richiamoId, {
          chiusoDa: ctx.userId,
          esito: req.body.esito,
        });
        if (!r) throw new ErroreApi(409, 'RICHIAMO_CHIUSO', 'Il richiamo è già chiuso');
        const nomi = await nomiUtenti(tx, utentiDi([r]));
        const v = voce(r, nomi);
        await audit(tx, contestoAudit(ctx), {
          azione: 'chiude',
          entitaTipo: 'richiamo',
          entitaId: r.id,
          sedeId,
          prima: { chiuso: false },
          dopo: { chiuso: true, esito: r.esito, durataSecondi: v.durataSecondi },
        });
        return { ...v, albero: schemaAlberoTracciabilita.parse(r.albero) };
      });
    },
  );
}
