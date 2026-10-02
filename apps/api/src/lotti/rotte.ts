/**
 * Materie prime e lotti al ricevimento (F-139, docs/06). Anagrafica delle materie prime con
 * `anagrafica` (lettura anche per chi registra i controlli, per scegliere al ricevimento); lotti
 * aggiunti a una registrazione di ricevimento con `registri` in scrittura sulla sede; giacenza
 * con `registri` in lettura. Audit su ogni creazione e modifica.
 */
import {
  audit,
  creaLotti,
  creaMateriaPrima,
  elencoLotti,
  elencoMateriePrime,
  leggiFornitore,
  leggiLotto,
  leggiMateriaPrima,
  leggiModello,
  leggiRegistrazione,
  modificaMateriaPrima,
  segnaLottoEsaurito,
  withTenant,
  type Db,
  type RigaMateriaPrima,
  type Tx,
} from '@haccp/db';
import {
  can,
  schemaDatiMateriaPrima,
  schemaElencoLotti,
  schemaElencoMateriePrime,
  schemaErrore,
  schemaFiltriLotti,
  schemaMateriaPrima,
  schemaModificaMateriaPrima,
  schemaNuoviLotti,
  schemaParametriSede,
  schemaParametriTenant,
  type Lotto,
  type MateriaPrima,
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

const materiaPubblica = (m: RigaMateriaPrima): MateriaPrima => ({
  id: m.id,
  nome: m.nome,
  categoria: m.categoria,
  unita: m.unita,
  fornitori: m.fornitori,
  attiva: m.attiva,
});

const lottoPubblico = (r: Awaited<ReturnType<typeof elencoLotti>>[number]): Lotto => ({
  id: r.lotto.id,
  sedeId: r.lotto.sedeId,
  materiaPrimaId: r.lotto.materiaPrimaId,
  materia: r.materia,
  codice: r.lotto.codice,
  scadenza: r.lotto.scadenza,
  tipoScadenza: r.lotto.tipoScadenza as Lotto['tipoScadenza'],
  quantita: r.lotto.quantita,
  unita: r.lotto.unita,
  fornitoreId: r.lotto.fornitoreId,
  fornitore: r.fornitore,
  registrazioneId: r.lotto.registrazioneId,
  ricevutoIl: r.lotto.ricevutoIl.toISOString(),
  esaurito: r.lotto.esauritoIl !== null,
});

/** Lettura delle materie prime: anagrafica, oppure chi registra i controlli in qualche sede. */
function richiediLetturaMaterie(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'anagrafica', 'lettura', s) || can(ctx, 'registri', 'scrittura', s),
  );
  if (!puo) richiedi(ctx, 'anagrafica', 'lettura');
}

async function lottiDiRegistrazione(tx: Tx, sedeId: string, registrazioneId: string) {
  return (await elencoLotti(tx, sedeId, { registrazioneId })).map(lottoPubblico);
}

export function rotteLotti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriMateria = z.object({ tenantId: z.uuid(), materiaId: z.uuid() });
  const parametriRegistrazione = schemaParametriSede.extend({ registrazioneId: z.uuid() });
  const parametriLotto = schemaParametriSede.extend({ lottoId: z.uuid() });

  app.get(
    '/materie-prime',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Materie prime dell’azienda (solo attive, salvo `tutte`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutte: z.stringbool().optional() }),
        response: { 200: schemaElencoMateriePrime, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaMaterie(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoMateriePrime(tx, req.query.tutte === true),
      );
      return { materie: righe.map(materiaPubblica) };
    },
  );

  app.post(
    '/materie-prime',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Nuova materia prima',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiMateriaPrima,
        response: { 201: schemaMateriaPrima, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const m = await withTenant(db, contestoDb(ctx), async (tx) => {
        for (const f of b.fornitori ?? [])
          if (!(await leggiFornitore(tx, f)))
            throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
        const riga = await creaMateriaPrima(tx, {
          tenantId: ctx.tenantId,
          nome: b.nome,
          categoria: b.categoria ?? null,
          unita: b.unita ?? null,
          fornitori: b.fornitori ?? [],
        });
        if (!riga)
          throw new ErroreApi(
            409,
            'NOME_DUPLICATO',
            'Esiste già una materia prima con questo nome',
          );
        const p = materiaPubblica(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'materia_prima',
          entitaId: riga.id,
          dopo: { ...p },
        });
        return p;
      });
      return reply.code(201).send(m);
    },
  );

  app.patch(
    '/materie-prime/:materiaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Modifica o disattiva una materia prima',
        security: [{ sessione: [] }],
        params: parametriMateria,
        body: schemaModificaMateriaPrima,
        response: { 200: schemaMateriaPrima, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiMateriaPrima(tx, req.params.materiaId);
        if (!prima) throw nonTrovato();
        for (const f of b.fornitori ?? [])
          if (!(await leggiFornitore(tx, f)))
            throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
        const campi = Object.fromEntries(
          (['nome', 'categoria', 'unita', 'fornitori', 'attiva'] as const).flatMap((k) =>
            b[k] === undefined ? [] : [[k, b[k]]],
          ),
        );
        let dopo;
        try {
          dopo = await modificaMateriaPrima(tx, prima.id, campi);
        } catch {
          throw new ErroreApi(
            409,
            'NOME_DUPLICATO',
            'Esiste già una materia prima con questo nome',
          );
        }
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'materia_prima',
          entitaId: prima.id,
          prima: materiaPubblica(prima),
          dopo: materiaPubblica(dopo),
        });
        return materiaPubblica(dopo);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/lotti',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Lotti ricevuti nella sede (in giacenza con `giacenza=true`)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriLotti,
        response: { 200: schemaElencoLotti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoLotti(tx, req.params.sedeId, {
          giacenza: req.query.giacenza === true,
          materiaPrimaId: req.query.materiaPrimaId,
        }),
      );
      return { lotti: righe.map(lottoPubblico) };
    },
  );

  app.get(
    '/sedi/:sedeId/registrazioni/:registrazioneId/lotti',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Lotti registrati con un ricevimento',
        security: [{ sessione: [] }],
        params: parametriRegistrazione,
        response: { 200: schemaElencoLotti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      const lotti = await withTenant(db, contestoDb(ctx), (tx) =>
        lottiDiRegistrazione(tx, req.params.sedeId, req.params.registrazioneId),
      );
      return { lotti };
    },
  );

  app.post(
    '/sedi/:sedeId/registrazioni/:registrazioneId/lotti',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Aggiunge le righe (lotti) a una registrazione di ricevimento merci',
        security: [{ sessione: [] }],
        params: parametriRegistrazione,
        body: schemaNuoviLotti,
        response: { 201: schemaElencoLotti, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, registrazioneId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const lotti = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRegistrazione(tx, registrazioneId);
        if (r?.sedeId !== sedeId) throw nonTrovato();
        const modello = await leggiModello(tx, r.modelloId);
        if (modello?.tipo !== 'ricevimento') {
          throw new ErroreApi(
            422,
            'NON_RICEVIMENTO',
            'La registrazione non è un ricevimento merci',
          );
        }
        const daRegistrazione = (r.valori as Record<string, unknown>)['fornitore'];
        const fornitoreRicevimento =
          daRegistrazione && typeof daRegistrazione === 'object' && 'id' in daRegistrazione
            ? String(daRegistrazione.id)
            : null;
        const righe = [];
        for (const riga of req.body.righe) {
          const m = await leggiMateriaPrima(tx, riga.materiaPrimaId);
          if (!m?.attiva)
            throw new ErroreApi(
              422,
              'MATERIA_NON_VALIDA',
              'Materia prima inesistente o disattivata',
            );
          const fornitoreId = riga.fornitoreId ?? fornitoreRicevimento;
          if (fornitoreId && !(await leggiFornitore(tx, fornitoreId)))
            throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
          righe.push({
            tenantId: ctx.tenantId,
            sedeId,
            materiaPrimaId: m.id,
            codice: riga.codice,
            scadenza: riga.scadenza ?? null,
            tipoScadenza: riga.scadenza ? riga.tipoScadenza : null,
            quantita: riga.quantita ?? null,
            unita: riga.unita ?? m.unita,
            fornitoreId,
            registrazioneId: r.id,
            ricevutoIl: r.eseguitaIl,
            creatoDa: ctx.userId,
          });
        }
        for (const l of await creaLotti(tx, righe)) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'lotto',
            entitaId: l.id,
            sedeId,
            dopo: {
              materiaPrimaId: l.materiaPrimaId,
              codice: l.codice,
              scadenza: l.scadenza,
              tipoScadenza: l.tipoScadenza,
              quantita: l.quantita,
              unita: l.unita,
              fornitoreId: l.fornitoreId,
              registrazioneId: l.registrazioneId,
            },
          });
        }
        return lottiDiRegistrazione(tx, sedeId, r.id);
      });
      return reply.code(201).send({ lotti });
    },
  );

  app.post(
    '/sedi/:sedeId/lotti/:lottoId/esaurito',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Segna un lotto come esaurito (o di nuovo in giacenza)',
        security: [{ sessione: [] }],
        params: parametriLotto,
        body: z.object({ esaurito: z.boolean() }),
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const l = await leggiLotto(tx, lottoId);
        if (l?.sedeId !== sedeId) throw nonTrovato();
        if ((l.esauritoIl !== null) === req.body.esaurito) return;
        await segnaLottoEsaurito(tx, l.id, req.body.esaurito);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'lotto',
          entitaId: l.id,
          sedeId,
          prima: { esaurito: l.esauritoIl !== null },
          dopo: { esaurito: req.body.esaurito },
        });
      });
      return reply.code(204).send(null);
    },
  );
}
