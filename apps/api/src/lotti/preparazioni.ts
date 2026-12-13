/**
 * Preparazioni (F-142, docs/06) con `registri` sulla sede: gli ingredienti sono lotti ricevuti
 * non esauriti o altre preparazioni della stessa sede; ogni preparazione ha un lotto interno.
 * Le ricette sono in `../ricette/rotte.ts` (corsia B, F-300).
 */
import {
  aMonteDi,
  aValleDi,
  audit,
  creaPreparazione,
  elencoLotti,
  elencoPreparazioni,
  ingredientiDi,
  leggiBloccoLotto,
  leggiLotto,
  leggiPreparazione,
  leggiRicetta,
  nomiUtenti,
  prossimoLottoInterno,
  withTenant,
  type Db,
  type PreparazioneCollegata,
  type RigaPreparazione,
  type Tx,
} from '@haccp/db';
import {
  dataLocale,
  giornoLocale,
  schemaDatiPreparazione,
  schemaElencoPreparazioni,
  schemaErrore,
  schemaParametriSede,
  schemaPreparazione,
  schemaTracciabilita,
  type Preparazione,
  type Tracciabilita,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { lottoPubblico } from './rotte.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

async function preparazionePubblica(
  tx: Tx,
  p: RigaPreparazione,
  ricetta: string | null,
): Promise<Preparazione> {
  const nomi = await nomiUtenti(tx, [p.creatoDa]);
  const ingredienti = await ingredientiDi(tx, p.id);
  return {
    id: p.id,
    sedeId: p.sedeId,
    nome: p.nome,
    ricetta,
    lottoInterno: p.lottoInterno,
    preparataIl: p.preparataIl.toISOString(),
    quantita: p.quantita,
    unita: p.unita,
    note: p.note,
    operatore: nomi.get(p.creatoDa) ?? '',
    ingredienti: ingredienti.map((i) => ({
      lottoId: i.lottoId,
      codiceLotto: i.codiceLotto,
      materia: i.materia,
      scadenza: i.scadenza,
      fornitore: i.fornitore,
      preparazioneId: i.daPreparazioneId,
      preparazione: i.preparazione,
      lottoInterno: i.lottoInterno,
    })),
  };
}

function vocePreparazione(
  r: Awaited<ReturnType<typeof elencoPreparazioni>>[number],
  nomi: Map<string, string>,
) {
  return {
    id: r.preparazione.id,
    sedeId: r.preparazione.sedeId,
    nome: r.preparazione.nome,
    ricetta: r.ricetta,
    lottoInterno: r.preparazione.lottoInterno,
    preparataIl: r.preparazione.preparataIl.toISOString(),
    quantita: r.preparazione.quantita,
    unita: r.preparazione.unita,
    note: r.preparazione.note,
    operatore: nomi.get(r.preparazione.creatoDa) ?? '',
    numeroIngredienti: r.ingredienti,
  };
}

const collegata = (p: PreparazioneCollegata) => ({
  ...p,
  preparataIl: p.preparataIl.toISOString(),
});

const dataIt = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '');

/** F-143: una riga per l'origine e per ogni lotto o preparazione collegati. */
export function csvTracciabilita(c: Tracciabilita): string {
  const righe: unknown[][] = [];
  if (c.lotto)
    righe.push([
      'origine',
      0,
      'lotto ricevuto',
      c.lotto.materia,
      c.lotto.codice,
      dataIt(c.lotto.scadenza),
      c.lotto.fornitore,
      '',
    ]);
  if (c.preparazione)
    righe.push([
      'origine',
      0,
      'preparazione',
      c.preparazione.nome,
      c.preparazione.lottoInterno,
      '',
      '',
      dataIt(dataLocale(new Date(c.preparazione.preparataIl))),
    ]);
  for (const l of c.aMonte.lotti)
    righe.push([
      'a monte',
      l.livello,
      'lotto ricevuto',
      l.materia,
      l.codice,
      dataIt(l.scadenza),
      l.fornitore,
      '',
    ]);
  for (const [direzione, elenco] of [
    ['a monte', c.aMonte.preparazioni],
    ['a valle', c.aValle],
  ] as const)
    for (const p of elenco)
      righe.push([
        direzione,
        p.livello,
        'preparazione',
        p.nome,
        p.lottoInterno,
        '',
        '',
        dataIt(dataLocale(new Date(p.preparataIl))),
      ]);
  return csv(
    [
      'Direzione',
      'Livello',
      'Tipo',
      'Materia o preparazione',
      'Lotto',
      'Scadenza',
      'Fornitore',
      'Preparata il',
    ],
    righe,
  );
}

export function rottePreparazioni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriPreparazione = schemaParametriSede.extend({ preparazioneId: z.uuid() });

  app.get(
    '/sedi/:sedeId/preparazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Preparazioni della sede, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({
          dal: z.iso.date().optional(),
          al: z.iso.date().optional(),
          /** F-143: parte del lotto interno o del nome. */
          cerca: z.string().trim().min(1).max(80).optional(),
        }),
        response: { 200: schemaElencoPreparazioni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoPreparazioni(tx, req.params.sedeId, {
          da: req.query.dal ? giornoLocale(req.query.dal).inizio : undefined,
          a: req.query.al ? giornoLocale(req.query.al).fine : undefined,
          cerca: req.query.cerca,
        });
        const nomi = await nomiUtenti(
          tx,
          righe.map((r) => r.preparazione.creatoDa),
        );
        return { preparazioni: righe.map((r) => vocePreparazione(r, nomi)) };
      });
    },
  );

  app.get(
    '/sedi/:sedeId/preparazioni/:preparazioneId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Dettaglio di una preparazione con i lotti usati',
        security: [{ sessione: [] }],
        params: parametriPreparazione,
        response: { 200: schemaPreparazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await leggiPreparazione(tx, req.params.preparazioneId);
        if (p?.sedeId !== req.params.sedeId) throw nonTrovato();
        const r = p.ricettaId ? await leggiRicetta(tx, p.ricettaId) : null;
        return preparazionePubblica(tx, p, r?.nome ?? null);
      });
    },
  );

  app.post(
    '/sedi/:sedeId/preparazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registra una preparazione con i lotti usati (le assegna un lotto interno)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiPreparazione,
        response: { 201: schemaPreparazione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const b = req.body;
      const p = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = b.ricettaId ? await leggiRicetta(tx, b.ricettaId) : null;
        if (b.ricettaId && !r?.attiva)
          throw new ErroreApi(422, 'RICETTA_NON_VALIDA', 'Ricetta inesistente o disattivata');
        const ingredienti = [];
        for (const i of b.ingredienti) {
          if ('lottoId' in i) {
            const l = await leggiLotto(tx, i.lottoId);
            if (l?.sedeId !== sedeId || l.esauritoIl !== null)
              throw new ErroreApi(422, 'LOTTO_NON_VALIDO', 'Lotto non in giacenza in questa sede');
            if (await leggiBloccoLotto(tx, l.id))
              throw new ErroreApi(422, 'LOTTO_BLOCCATO', 'Lotto bloccato: non si può usare', {
                lottoId: l.id,
              });
            ingredienti.push({ lottoId: l.id, daPreparazioneId: null });
          } else {
            const o = await leggiPreparazione(tx, i.preparazioneId);
            if (o?.sedeId !== sedeId)
              throw new ErroreApi(422, 'PREPARAZIONE_NON_VALIDA', 'Preparazione di un’altra sede');
            ingredienti.push({ lottoId: null, daPreparazioneId: o.id });
          }
        }
        const preparataIl = new Date(b.preparataIl);
        const riga = await creaPreparazione(
          tx,
          {
            tenantId: ctx.tenantId,
            sedeId,
            ricettaId: r?.id ?? null,
            nome: b.nome,
            lottoInterno: await prossimoLottoInterno(tx, sedeId, dataLocale(preparataIl)),
            preparataIl,
            quantita: b.quantita ?? null,
            unita: b.unita ?? null,
            note: b.note ?? null,
            creatoDa: ctx.userId,
          },
          ingredienti,
        );
        if (!riga)
          throw new ErroreApi(409, 'LOTTO_INTERNO_OCCUPATO', 'Riprova: lotto interno già usato');
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'preparazione',
          entitaId: riga.id,
          sedeId,
          dopo: {
            nome: riga.nome,
            lottoInterno: riga.lottoInterno,
            ricettaId: riga.ricettaId,
            preparataIl: riga.preparataIl.toISOString(),
            ingredienti,
          },
        });
        return preparazionePubblica(tx, riga, r?.nome ?? null);
      });
      return reply.code(201).send(p);
    },
  );

  /** F-143: catena di un lotto ricevuto o di una preparazione della sede (null: non trovata). */
  async function catena(
    tx: Tx,
    sedeId: string,
    tipo: 'lotto' | 'preparazione',
    id: string,
  ): Promise<Tracciabilita | null> {
    if (tipo === 'lotto') {
      const [l] = await elencoLotti(tx, sedeId, { id });
      if (!l) return null;
      return {
        lotto: lottoPubblico(l),
        preparazione: null,
        aMonte: { lotti: [], preparazioni: [] },
        aValle: (await aValleDi(tx, { lottoId: id })).map(collegata),
      };
    }
    const [p] = await elencoPreparazioni(tx, sedeId, { id });
    if (!p) return null;
    const nomi = await nomiUtenti(tx, [p.preparazione.creatoDa]);
    const monte = await aMonteDi(tx, id);
    return {
      lotto: null,
      preparazione: vocePreparazione(p, nomi),
      aMonte: { lotti: monte.lotti, preparazioni: monte.preparazioni.map(collegata) },
      aValle: (await aValleDi(tx, { preparazioneId: id })).map(collegata),
    };
  }

  for (const { percorso, tipo } of [
    { percorso: 'lotti', tipo: 'lotto' },
    { percorso: 'preparazioni', tipo: 'preparazione' },
  ] as const) {
    const params = schemaParametriSede.extend({ id: z.uuid() });
    app.get(
      `/sedi/:sedeId/${percorso}/:id/tracciabilita`,
      {
        schema: {
          tags: ['lotti'],
          summary:
            tipo === 'lotto'
              ? 'Preparazioni che contengono un lotto ricevuto, su più livelli (a valle)'
              : 'Lotti e fornitori usati (a monte) e preparazioni che la contengono (a valle)',
          security: [{ sessione: [] }],
          params,
          response: { 200: schemaTracciabilita, ...errori },
        },
      },
      async (req) => {
        const ctx = contesto(req);
        richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
        const c = await withTenant(db, contestoDb(ctx), (tx) =>
          catena(tx, req.params.sedeId, tipo, req.params.id),
        );
        if (!c) throw nonTrovato();
        return c;
      },
    );

    app.get(
      `/sedi/:sedeId/${percorso}/:id/tracciabilita.csv`,
      {
        schema: {
          tags: ['lotti'],
          summary: 'Elenco CSV della catena, per un eventuale ritiro o richiamo',
          security: [{ sessione: [] }],
          params,
          response: { 200: z.string(), ...errori },
        },
      },
      async (req, reply) => {
        const ctx = contesto(req);
        const { sedeId, id } = req.params;
        richiedi(ctx, 'registri', 'lettura', sedeId);
        const c = await withTenant(db, contestoDb(ctx), async (tx) => {
          const r = await catena(tx, sedeId, tipo, id);
          if (!r) throw nonTrovato();
          await audit(tx, contestoAudit(ctx), {
            azione: 'export',
            entitaTipo: tipo,
            entitaId: id,
            sedeId,
            dopo: { formato: 'csv', tracciabilita: true },
          });
          return r;
        });
        const origine = c.lotto?.codice ?? c.preparazione?.lottoInterno ?? id;
        return reply
          .header('content-type', 'text/csv; charset=utf-8')
          .header(
            'content-disposition',
            `attachment; filename="tracciabilita-${origine.replace(/[^\w.-]/g, '_')}.csv"`,
          )
          .send(csvTracciabilita(c));
      },
    );
  }
}
