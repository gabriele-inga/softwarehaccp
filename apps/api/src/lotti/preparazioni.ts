/**
 * Ricette e preparazioni (F-142, docs/06). Ricette con `config_registri` (lettura anche per chi
 * registra); preparazioni con `registri` sulla sede: gli ingredienti sono lotti ricevuti non
 * esauriti o altre preparazioni della stessa sede; ogni preparazione ha un lotto interno.
 */
import {
  audit,
  creaPreparazione,
  creaRicetta,
  elencoPreparazioni,
  elencoRicette,
  ingredientiDi,
  leggiLotto,
  leggiMateriaPrima,
  leggiPreparazione,
  leggiRicetta,
  modificaRicetta,
  nomiUtenti,
  prossimoLottoInterno,
  withTenant,
  type Db,
  type RigaPreparazione,
  type RigaRicetta,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  giornoLocale,
  schemaDatiPreparazione,
  schemaDatiRicetta,
  schemaElencoPreparazioni,
  schemaElencoRicette,
  schemaErrore,
  schemaModificaRicetta,
  schemaParametriSede,
  schemaParametriTenant,
  schemaPreparazione,
  schemaRicetta,
  type Preparazione,
  type Ricetta,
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

const ricettaPubblica = (r: RigaRicetta): Ricetta => ({
  id: r.id,
  nome: r.nome,
  ingredienti: r.ingredienti,
  note: r.note,
  attiva: r.attiva,
});

function richiediLetturaRicette(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'config_registri', 'lettura', s) || can(ctx, 'registri', 'scrittura', s),
  );
  if (!puo) richiedi(ctx, 'config_registri', 'lettura');
}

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

export function rottePreparazioni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRicetta = z.object({ tenantId: z.uuid(), ricettaId: z.uuid() });
  const parametriPreparazione = schemaParametriSede.extend({ preparazioneId: z.uuid() });

  async function controllaIngredienti(tx: Tx, ingredienti: readonly string[]) {
    for (const id of ingredienti) {
      const m = await leggiMateriaPrima(tx, id);
      if (!m) throw new ErroreApi(422, 'MATERIA_NON_VALIDA', 'Materia prima inesistente');
    }
  }

  app.get(
    '/ricette',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Ricette dell’azienda (solo attive, salvo `tutte`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutte: z.stringbool().optional() }),
        response: { 200: schemaElencoRicette, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      const righe = await withTenant(db, contestoDb(ctx), (tx) =>
        elencoRicette(tx, req.query.tutte === true),
      );
      return { ricette: righe.map(ricettaPubblica) };
    },
  );

  app.post(
    '/ricette',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Nuova ricetta con gli ingredienti predefiniti',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiRicetta,
        response: { 201: schemaRicetta, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaIngredienti(tx, b.ingredienti ?? []);
        const riga = await creaRicetta(tx, {
          tenantId: ctx.tenantId,
          nome: b.nome,
          ingredienti: b.ingredienti ?? [],
          note: b.note ?? null,
        });
        if (!riga)
          throw new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già una ricetta con questo nome');
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'ricetta',
          entitaId: riga.id,
          dopo: ricettaPubblica(riga),
        });
        return ricettaPubblica(riga);
      });
      return reply.code(201).send(r);
    },
  );

  app.patch(
    '/ricette/:ricettaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Modifica o disattiva una ricetta',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        body: schemaModificaRicetta,
        response: { 200: schemaRicetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiRicetta(tx, req.params.ricettaId);
        if (!prima) throw nonTrovato();
        await controllaIngredienti(tx, b.ingredienti ?? []);
        const campi = Object.fromEntries(
          (['nome', 'ingredienti', 'note', 'attiva'] as const).flatMap((k) =>
            b[k] === undefined ? [] : [[k, b[k]]],
          ),
        );
        let dopo;
        try {
          dopo = await modificaRicetta(tx, prima.id, campi);
        } catch {
          throw new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già una ricetta con questo nome');
        }
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'ricetta',
          entitaId: prima.id,
          prima: ricettaPubblica(prima),
          dopo: ricettaPubblica(dopo),
        });
        return ricettaPubblica(dopo);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/preparazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Preparazioni della sede, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ dal: z.iso.date().optional(), al: z.iso.date().optional() }),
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
        });
        const nomi = await nomiUtenti(
          tx,
          righe.map((r) => r.preparazione.creatoDa),
        );
        return {
          preparazioni: righe.map((r) => ({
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
          })),
        };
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
}
