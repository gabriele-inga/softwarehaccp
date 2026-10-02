/**
 * Consultazione dell'audit log (F-081, docs/06): voci filtrate con prima/dopo e paginazione a
 * cursore, export CSV e verifica della catena hash. Solo con `audit` in lettura; la RLS limita
 * alle sedi in ambito (le voci aziendali solo a chi vede tutte le sedi).
 */
import { audit, elencoAudit, verificaCatenaAudit, withTenant, type Db } from '@haccp/db';
import {
  giornoLocale,
  schemaElencoAudit,
  schemaErrore,
  schemaFiltriAudit,
  schemaParametriTenant,
  schemaVerificaAudit,
  type FiltriAudit,
  type VoceAudit,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore };
const PAGINA = 50;
/** Voci massime di un export CSV (parametro tecnico). */
const MASSIMO_CSV = 10_000;

type Riga = Awaited<ReturnType<typeof elencoAudit>>[number];

const pubblica = (r: Riga): VoceAudit => ({
  progressivo: r.riga.progressivo,
  il: r.riga.il.toISOString(),
  attore: r.riga.attore === 'sistema' ? 'sistema' : 'utente',
  utente: r.riga.utenteId
    ? {
        id: r.riga.utenteId,
        nome: [r.nome, r.cognome].filter(Boolean).join(' ') || (r.email ?? ''),
      }
    : null,
  azione: r.riga.azione,
  entitaTipo: r.riga.entitaTipo,
  entitaId: r.riga.entitaId,
  sedeId: r.riga.sedeId,
  prima: r.riga.prima ?? null,
  dopo: r.riga.dopo ?? null,
  motivo: r.riga.motivo,
});

const filtriDb = (q: z.output<typeof schemaFiltriAudit>) => ({
  utenteId: q.utenteId,
  entitaTipo: q.entitaTipo,
  entitaId: q.entitaId,
  azione: q.azione,
  da: q.dal ? giornoLocale(q.dal).inizio : undefined,
  a: q.al ? giornoLocale(q.al).fine : undefined,
  prima: q.cursore,
});

/** BOM UTF-8: i fogli di calcolo riconoscono la codifica degli accenti. */
const BOM = String.fromCharCode(0xfeff);

function cella(v: unknown): string {
  const t =
    v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

export function csvAudit(voci: readonly VoceAudit[]): string {
  const intestazione = [
    'progressivo',
    'il',
    'attore',
    'utente',
    'azione',
    'entita_tipo',
    'entita_id',
    'sede_id',
    'prima',
    'dopo',
    'motivo',
  ];
  const righe = voci.map((v) =>
    [
      v.progressivo,
      v.il,
      v.attore,
      v.utente?.nome ?? '',
      v.azione,
      v.entitaTipo,
      v.entitaId,
      v.sedeId,
      v.prima,
      v.dopo,
      v.motivo,
    ]
      .map(cella)
      .join(';'),
  );
  return `${BOM}${[intestazione.join(';'), ...righe].join('\r\n')}\r\n`;
}

export function rotteAudit(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/audit',
    {
      schema: {
        tags: ['audit'],
        summary: 'Voci dell’audit log, dalla più recente, con prima e dopo',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriAudit,
        response: { 200: schemaElencoAudit, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'audit', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoAudit(tx, { ...filtriDb(req.query), limite: PAGINA }),
      );
      const voci = righe.slice(0, PAGINA).map(pubblica);
      return {
        voci,
        cursore: righe.length > PAGINA ? (voci.at(-1)?.progressivo ?? null) : null,
      };
    },
  );

  app.get(
    '/audit.csv',
    {
      schema: {
        tags: ['audit'],
        summary: 'Export CSV delle voci filtrate (al massimo 10.000)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriAudit,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'audit', 'lettura');
      const q: FiltriAudit = req.query;
      const voci = await withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoAudit(tx, { ...filtriDb(req.query), limite: MASSIMO_CSV });
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'audit_log',
          dopo: { formato: 'csv', filtri: q, voci: Math.min(righe.length, MASSIMO_CSV) },
        });
        return righe.slice(0, MASSIMO_CSV).map(pubblica);
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header(
          'content-disposition',
          `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"`,
        )
        .send(csvAudit(voci));
    },
  );

  app.get(
    '/audit/verifica',
    {
      schema: {
        tags: ['audit'],
        summary: 'Verifica dell’integrità della catena hash dell’azienda',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaVerificaAudit, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'audit', 'lettura');
      // La verifica ricalcola tutta la catena (anche le righe di sedi fuori ambito) ma
      // restituisce solo l'esito, senza dati delle voci.
      const esito = await verificaCatenaAudit(db, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        sedi: '*',
      });
      return esito.valida
        ? { valida: true, righe: esito.righe, primoAnelloRotto: null, motivo: null }
        : {
            valida: false,
            righe: esito.righe,
            primoAnelloRotto: esito.primoAnelloRotto,
            motivo: esito.motivo,
          };
    },
  );
}
