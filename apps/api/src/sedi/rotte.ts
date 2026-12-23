/**
 * Sedi e locali (F-018, docs/06): elenco (sedi dell'ambito), creazione con limite del piano,
 * modifica, archiviazione (mai cancellazione), locali ordinabili. Ogni modifica nell'audit log.
 */
import {
  audit,
  bloccaNomiLocali,
  contaSediAttive,
  creaLocale,
  creaSede,
  elencoLocali,
  elencoSedi,
  leggiLocale,
  leggiSede,
  modificaLocale,
  modificaSede,
  riordinaLocali,
  withTenant,
  type Db,
  type RigaLocale,
  type RigaSede,
  type Tx,
} from '@haccp/db';
import {
  chiaveNome,
  CONFIG_PIANI,
  schemaDatiLocale,
  schemaDatiSede,
  schemaElencoLocali,
  schemaElencoSedi,
  schemaErrore,
  schemaLocale,
  schemaModificaLocale,
  schemaModificaSede,
  schemaOrdineLocali,
  schemaParametriLocale,
  schemaParametriSede,
  schemaParametriTenant,
  schemaSede,
  verificaPermesso,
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

const CAMPI_SEDE = [
  'nome',
  'indirizzo',
  'comune',
  'provincia',
  'cap',
  'numeroRegistrazione',
  'telefono',
  'sogliaTardivaMinuti',
  'finestraCorrezioneMinuti',
  'giorniIspezione',
] as const;

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

/** Con `anagrafica` almeno in lettura tutti i dati; altrimenti solo nome (per il selettore). */
function sedePubblica(s: RigaSede, completa: boolean) {
  const vuoto = null;
  return {
    id: s.id,
    nome: s.nome,
    indirizzo: completa ? s.indirizzo : vuoto,
    comune: completa ? s.comune : vuoto,
    provincia: completa ? s.provincia : vuoto,
    cap: completa ? s.cap : vuoto,
    numeroRegistrazione: completa ? s.numeroRegistrazione : vuoto,
    telefono: completa ? s.telefono : vuoto,
    sogliaTardivaMinuti: completa ? s.sogliaTardivaMinuti : null,
    finestraCorrezioneMinuti: completa ? s.finestraCorrezioneMinuti : null,
    giorniIspezione: s.giorniIspezione,
    archiviata: s.archiviataIl !== null,
  };
}

/**
 * F-411 (collaudo B-32): il nome è già di un altro locale attivo della sede, senza contare
 * maiuscole e spazi in più. Il blocco rende il controllo sicuro con due invii insieme.
 */
async function controllaNomeLocale(tx: Tx, sedeId: string, nome: string, escludi?: string) {
  await bloccaNomiLocali(tx, sedeId);
  const chiave = chiaveNome(nome);
  const locali = await elencoLocali(tx, sedeId);
  if (locali.some((l) => l.id !== escludi && chiaveNome(l.nome) === chiave))
    throw new ErroreApi(
      409,
      'NOME_DUPLICATO',
      'Esiste già un locale con questo nome in questa sede',
    );
}

const localePubblico = (l: RigaLocale) => ({
  id: l.id,
  sedeId: l.sedeId,
  nome: l.nome,
  ordine: l.ordine,
  archiviato: l.archiviatoIl !== null,
});

function diff<T extends Record<string, unknown>>(prima: T, dopo: T, campi: readonly (keyof T)[]) {
  const cambiati = campi.filter((k) => prima[k] !== dopo[k]);
  return {
    prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
    dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
  };
}

/** Il piano ammette un'altra sede attiva? (conteggio su tutte le sedi del tenant) */
async function controllaLimiteSedi(tx: Tx, ctx: ContestoRichiesta): Promise<void> {
  const massimo = CONFIG_PIANI[ctx.piano].limiti.sedi;
  if (massimo === null) return;
  if ((await contaSediAttive(tx)) >= massimo) {
    throw new ErroreApi(
      422,
      'LIMITE_PIANO',
      `Il piano dell'azienda consente al massimo ${String(massimo)} ${massimo === 1 ? 'sede attiva' : 'sedi attive'}`,
      { limite: 'sedi', massimo },
    );
  }
}

/** Sede visibile nell'ambito, altrimenti 404. */
async function sedeOppure404(tx: Tx, sedeId: string): Promise<RigaSede> {
  const s = await leggiSede(tx, sedeId);
  if (!s) throw nonTrovato();
  return s;
}

export function rotteSedi(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

  app.get(
    '/sedi',
    {
      schema: {
        tags: ['sedi'],
        summary: "Sedi dell'ambito dell'utente (solo nome senza permesso sull'anagrafica)",
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ archiviate: z.enum(['true', 'false']).optional() }),
        response: { 200: schemaElencoSedi, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const completa = verificaPermesso(ctx, 'anagrafica', 'lettura') === 'consentito';
      const sedi = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoSedi(tx, completa && req.query.archiviate === 'true'),
      );
      return { sedi: sedi.map((s) => sedePubblica(s, completa)) };
    },
  );

  app.post(
    '/sedi',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Nuova sede (entro il limite del piano)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiSede,
        response: { 201: schemaSede, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      // Una nuova sede non sarebbe nell'ambito di chi vede solo alcune sedi.
      if (ctx.sedi !== '*') {
        throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Serve l’accesso a tutte le sedi');
      }
      const b = req.body;
      const campi = {
        nome: b.nome,
        indirizzo: b.indirizzo ?? null,
        comune: b.comune ?? null,
        provincia: b.provincia ?? null,
        cap: b.cap ?? null,
        numeroRegistrazione: b.numeroRegistrazione ?? null,
        telefono: b.telefono ?? null,
        sogliaTardivaMinuti: b.sogliaTardivaMinuti ?? null,
        finestraCorrezioneMinuti: b.finestraCorrezioneMinuti ?? null,
        giorniIspezione: b.giorniIspezione ?? null,
      };
      const s = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaLimiteSedi(tx, ctx);
        const nuova = await creaSede(tx, ctx.tenantId, campi);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'sede',
          entitaId: nuova.id,
          sedeId: nuova.id,
          dopo: { ...campi },
        });
        return nuova;
      });
      return reply.code(201).send(sedePubblica(s, true));
    },
  );

  app.get(
    '/sedi/:sedeId',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Dettaglio di una sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaSede, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura', req.params.sedeId);
      const s = await withTenant(db, contestoDb(ctx), (tx) => sedeOppure404(tx, req.params.sedeId));
      return sedePubblica(s, true);
    },
  );

  app.patch(
    '/sedi/:sedeId',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Modifica i dati di una sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaModificaSede,
        response: { 200: schemaSede, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      const campi = Object.fromEntries(
        Object.entries(req.body).filter(([, v]) => v !== undefined),
      ) as Parameters<typeof modificaSede>[2];
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await sedeOppure404(tx, sedeId);
        const esito = await modificaSede(tx, sedeId, campi);
        if (!esito) throw nonTrovato();
        const d = diff(esito.prima, esito.dopo, CAMPI_SEDE);
        if (Object.keys(d.dopo).length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'sede',
            entitaId: sedeId,
            sedeId,
            ...d,
          });
        }
        return sedePubblica(esito.dopo, true);
      });
    },
  );

  for (const azione of ['archivia', 'ripristina'] as const) {
    app.post(
      `/sedi/:sedeId/${azione}`,
      {
        schema: {
          tags: ['sedi'],
          summary:
            azione === 'archivia'
              ? 'Archivia una sede (resta nello storico)'
              : 'Ripristina una sede archiviata',
          security: [{ sessione: [] }],
          params: schemaParametriSede,
          response: { 200: schemaSede, ...errori },
        },
      },
      async (req) => {
        const ctx = contesto(req);
        const { sedeId } = req.params;
        richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
        return withTenant(db, contestoDb(ctx), async (tx) => {
          const s = await sedeOppure404(tx, sedeId);
          const archiviata = s.archiviataIl !== null;
          if (archiviata === (azione === 'archivia')) return sedePubblica(s, true);
          if (azione === 'ripristina') await controllaLimiteSedi(tx, ctx);
          const esito = await modificaSede(tx, sedeId, {
            archiviataIl: azione === 'archivia' ? new Date() : null,
          });
          if (!esito) throw nonTrovato();
          await audit(tx, contestoAudit(ctx), {
            azione,
            entitaTipo: 'sede',
            entitaId: sedeId,
            sedeId,
            prima: { archiviata },
            dopo: { archiviata: !archiviata },
          });
          return sedePubblica(esito.dopo, true);
        });
      },
    );
  }

  app.get(
    '/sedi/:sedeId/locali',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Locali/aree della sede, in ordine',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ archiviati: z.enum(['true', 'false']).optional() }),
        response: { 200: schemaElencoLocali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const locali = await withTenant(db, contestoDb(ctx), async (tx) => {
        await sedeOppure404(tx, sedeId);
        return elencoLocali(tx, sedeId, req.query.archiviati === 'true');
      });
      return { locali: locali.map(localePubblico) };
    },
  );

  app.post(
    '/sedi/:sedeId/locali',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Nuovo locale in fondo all’elenco',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiLocale,
        response: { 201: schemaLocale, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      const l = await withTenant(db, contestoDb(ctx), async (tx) => {
        await sedeOppure404(tx, sedeId);
        await controllaNomeLocale(tx, sedeId, req.body.nome);
        const nuovo = await creaLocale(tx, ctx.tenantId, sedeId, req.body.nome);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'locale',
          entitaId: nuovo.id,
          sedeId,
          dopo: { nome: nuovo.nome },
        });
        return nuovo;
      });
      return reply.code(201).send(localePubblico(l));
    },
  );

  app.patch(
    '/sedi/:sedeId/locali/:localeId',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Rinomina, archivia o ripristina un locale',
        security: [{ sessione: [] }],
        params: schemaParametriLocale,
        body: schemaModificaLocale,
        response: { 200: schemaLocale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, localeId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiLocale(tx, localeId);
        if (!attuale || attuale.sedeId !== sedeId) throw nonTrovato();
        const nome = req.body.nome ?? attuale.nome;
        const attivoDopo = !(req.body.archiviato ?? attuale.archiviatoIl !== null);
        const ripristina = attuale.archiviatoIl !== null && req.body.archiviato === false;
        if (attivoDopo && (nome !== attuale.nome || ripristina))
          await controllaNomeLocale(tx, sedeId, nome, localeId);
        const esito = await modificaLocale(tx, localeId, {
          ...(req.body.nome === undefined ? {} : { nome: req.body.nome }),
          ...(req.body.archiviato === undefined
            ? {}
            : { archiviatoIl: req.body.archiviato ? new Date() : null }),
        });
        if (!esito || esito.prima.sedeId !== sedeId) throw nonTrovato();
        const prima = localePubblico(esito.prima);
        const dopo = localePubblico(esito.dopo);
        const d = diff(prima, dopo, ['nome', 'archiviato']);
        if (Object.keys(d.dopo).length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'locale',
            entitaId: localeId,
            sedeId,
            ...d,
          });
        }
        return dopo;
      });
    },
  );

  app.put(
    '/sedi/:sedeId/locali/ordine',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Nuovo ordine dei locali (tutti i locali non archiviati della sede)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaOrdineLocali,
        response: { 200: schemaElencoLocali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await sedeOppure404(tx, sedeId);
        const prima = (await elencoLocali(tx, sedeId)).map((l) => l.id);
        if (!(await riordinaLocali(tx, sedeId, req.body.ids))) {
          throw new ErroreApi(
            422,
            'ORDINE_NON_VALIDO',
            'L’elenco non corrisponde ai locali della sede',
          );
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'riordina',
          entitaTipo: 'locale',
          sedeId,
          prima: { ordine: prima },
          dopo: { ordine: req.body.ids },
        });
        return { locali: (await elencoLocali(tx, sedeId)).map(localePubblico) };
      });
    },
  );
}
