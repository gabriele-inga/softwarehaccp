/**
 * F-242: scheda del lotto di materia prima ed etichetta di identificazione con QR. Il QR contiene
 * solo il link interno all'app `URL_APP/t/<azienda>/lotti/<sede>/<lotto>` (nessun token pubblico):
 * la scheda si apre solo con una sessione nella stessa azienda e con la sede del lotto in ambito
 * (`registri` in lettura), altrimenti 404/403 come le altre rotte. La stampa la fa il browser con
 * i formati di stampa aziendali (F-145, corsia B, riusati senza modifiche); ogni stampa e
 * ristampa va nell'audit del lotto (`stampa_etichetta` / `ristampa_etichetta`) con copie e formato.
 */
import { audit, elencoLotti, stampeEtichettaLotto, withTenant, type Db, type Tx } from '@haccp/db';
import {
  schemaErrore,
  schemaEtichettaLotto,
  schemaParametriSede,
  schemaRichiestaEtichettaLotto,
  schemaSchedaLotto,
  type SchedaLotto,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import QRCode from 'qrcode';
import { z } from 'zod';
import { formatoPerStampa } from '../etichette/formati.js';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { lottoPubblico } from './rotte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

/** Link interno della scheda del lotto, scritto nel QR (solo identificativi, nessun dato). */
export const urlLotto = (urlApp: string, tenantId: string, sedeId: string, lottoId: string) =>
  `${urlApp.replace(/\/$/, '')}/t/${encodeURIComponent(tenantId)}/lotti/${encodeURIComponent(
    sedeId,
  )}/${encodeURIComponent(lottoId)}`;

/** QR del link come immagine SVG (data URL), nitida a qualunque misura dell'etichetta. */
export async function qrSvg(url: string): Promise<string> {
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function scheda(
  tx: Tx,
  urlApp: string,
  tenantId: string,
  sedeId: string,
  lottoId: string,
): Promise<SchedaLotto> {
  const [r] = await elencoLotti(tx, sedeId, { id: lottoId });
  if (!r) throw nonTrovato();
  const stampe = await stampeEtichettaLotto(tx, lottoId);
  const url = urlLotto(urlApp, tenantId, sedeId, lottoId);
  return {
    ...lottoPubblico(r),
    url,
    qr: await qrSvg(url),
    stampe: stampe.numero,
    ultimaStampa: stampe.ultima?.toISOString() ?? null,
  };
}

export function rotteEtichettaLotto(
  istanza: FastifyInstance,
  { db, urlApp }: { db: Db; urlApp: string },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriLotto = schemaParametriSede.extend({ lottoId: z.uuid() });

  app.get(
    '/sedi/:sedeId/lotti/:lottoId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Scheda del lotto di materia prima (aperta anche dal QR dell’etichetta)',
        security: [{ sessione: [] }],
        params: parametriLotto,
        response: { 200: schemaSchedaLotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), (tx) =>
        scheda(tx, urlApp, ctx.tenantId, sedeId, lottoId),
      );
    },
  );

  app.post(
    '/sedi/:sedeId/lotti/:lottoId/etichetta',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registra la stampa (o ristampa) dell’etichetta del lotto e restituisce i dati',
        security: [{ sessione: [] }],
        params: parametriLotto,
        body: schemaRichiestaEtichettaLotto,
        response: { 201: schemaEtichettaLotto, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      // Come le etichette interne (F-103): stampa chi registra i controlli della sede.
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const { copie, formatoId } = req.body;
      const esito = await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await scheda(tx, urlApp, ctx.tenantId, sedeId, lottoId);
        const formato = formatoId ? await formatoPerStampa(tx, formatoId) : null;
        const ristampa = prima.stampe > 0;
        await audit(tx, contestoAudit(ctx), {
          azione: ristampa ? 'ristampa_etichetta' : 'stampa_etichetta',
          entitaTipo: 'lotto',
          entitaId: lottoId,
          sedeId,
          dopo: {
            codice: prima.codice,
            copie,
            formatoId: formato?.id ?? null,
            formato: formato?.nome ?? null,
          },
        });
        const dopo = await stampeEtichettaLotto(tx, lottoId);
        return {
          scheda: {
            ...prima,
            stampe: dopo.numero,
            ultimaStampa: dopo.ultima?.toISOString() ?? null,
          },
          copie,
          formato,
          ristampa,
        };
      });
      return reply.code(201).send(esito);
    },
  );
}
