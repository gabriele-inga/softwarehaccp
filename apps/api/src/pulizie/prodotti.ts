/**
 * Prodotti di pulizia e sanificazione (F-225, corsia B; docs/06): anagrafica aziendale con
 * dosaggio, tempo di contatto, risciacquo e scheda tecnica, collegata alle voci del piano
 * pulizie. Si legge con i registri (chi esegue le pulizie vede come usarli), si gestisce con
 * `config_registri`. Non si cancella: si disattiva.
 */
import {
  audit,
  creaProdottoPulizia,
  leggiFile,
  leggiProdottoPulizia,
  modificaProdottoPulizia,
  nomeProdottoPuliziaUsato,
  prodottiPulizia,
  withTenant,
  type Db,
  type RigaProdottoPulizia,
  type Tx,
} from '@haccp/db';
import {
  schemaElencoProdottiPulizia,
  schemaErrore,
  schemaModificaProdottoPulizia,
  schemaNuovoProdottoPulizia,
  schemaParametriProdottoPulizia,
  schemaProdottoPulizia,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { prodottoPuliziaPubblico } from '../registri/piano-pulizie.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const CAMPI = [
  'nome',
  'tipo',
  'dosaggio',
  'tempoContattoMinuti',
  'risciacquo',
  'schedaFileId',
  'note',
  'attivo',
] as const;

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const nomeUsato = () =>
  new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già un prodotto con questo nome');

/** La scheda è un file caricato dei registri (leggibile da chi esegue le pulizie). */
async function controllaScheda(tx: Tx, fileId: string | null | undefined, attuale?: string | null) {
  if (!fileId || fileId === attuale) return;
  const f = await leggiFile(tx, fileId);
  if (f?.stato !== 'caricato' || f.funzionalita !== 'registri' || f.sedeId !== null) {
    throw new ErroreApi(422, 'FILE_NON_VALIDO', 'Scheda del prodotto non caricata');
  }
}

const valori = (p: RigaProdottoPulizia, campi: readonly (typeof CAMPI)[number][]) =>
  Object.fromEntries(campi.map((k) => [k, p[k]]));

export function rotteProdottiPulizia(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/prodotti-pulizia',
    {
      schema: {
        tags: ['registri'],
        summary: 'Prodotti di pulizia e sanificazione dell’azienda (attivi e disattivati)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid() }),
        response: { 200: schemaElencoProdottiPulizia, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), (tx) => prodottiPulizia(tx));
      return { prodotti: righe.map(prodottoPuliziaPubblico) };
    },
  );

  app.post(
    '/prodotti-pulizia',
    {
      schema: {
        tags: ['registri'],
        summary: 'Nuovo prodotto di pulizia o sanificazione',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid() }),
        body: schemaNuovoProdottoPulizia,
        response: { 201: schemaProdottoPulizia, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const b = req.body;
      const nuovo = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaScheda(tx, b.schedaFileId);
        if (await nomeProdottoPuliziaUsato(tx, b.nome)) throw nomeUsato();
        const p = await creaProdottoPulizia(tx, ctx.tenantId, {
          nome: b.nome,
          tipo: b.tipo,
          dosaggio: b.dosaggio ?? null,
          tempoContattoMinuti: b.tempoContattoMinuti ?? null,
          risciacquo: b.risciacquo ?? null,
          schedaFileId: b.schedaFileId ?? null,
          note: b.note ?? null,
        });
        if (!p) throw nomeUsato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'prodotto_pulizia',
          entitaId: p.id,
          dopo: valori(p, CAMPI),
        });
        return p;
      });
      return reply.code(201).send(prodottoPuliziaPubblico(nuovo));
    },
  );

  app.patch(
    '/prodotti-pulizia/:prodottoId',
    {
      schema: {
        tags: ['registri'],
        summary: 'Modifica o disattiva un prodotto di pulizia o sanificazione',
        security: [{ sessione: [] }],
        params: schemaParametriProdottoPulizia,
        body: schemaModificaProdottoPulizia,
        response: { 200: schemaProdottoPulizia, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const b = req.body;
      const p = await withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiProdottoPulizia(tx, req.params.prodottoId);
        if (!attuale) throw nonTrovato();
        await controllaScheda(tx, b.schedaFileId, attuale.schedaFileId);
        if (b.nome !== undefined && (await nomeProdottoPuliziaUsato(tx, b.nome, attuale.id)))
          throw nomeUsato();
        const campi = Object.fromEntries(
          CAMPI.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]),
        );
        const nuovo = await modificaProdottoPulizia(tx, attuale.id, campi);
        if (!nuovo) throw nonTrovato();
        const cambiati = CAMPI.filter((k) => attuale[k] !== nuovo[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'prodotto_pulizia',
            entitaId: attuale.id,
            prima: valori(attuale, cambiati),
            dopo: valori(nuovo, cambiati),
          });
        }
        return nuovo;
      });
      return prodottoPuliziaPubblico(p);
    },
  );
}
