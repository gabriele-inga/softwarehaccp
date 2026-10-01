/**
 * Addetti e Responsabile HACCP (F-019, docs/05): anagrafica del personale con sedi e utente
 * collegato facoltativo, storico dei Responsabili HACCP aziendali o per sede. Lettura e scrittura
 * con `anagrafica`; chi vede solo alcune sedi vede gli addetti senza sede o di una sua sede e
 * assegna solo le proprie sedi.
 */
import {
  addettoDiUtente,
  audit,
  elencoAddetti,
  leggiAddetto,
  leggiSede,
  membriAttivi,
  nominaResponsabile,
  nomiUtenti,
  salvaAddetto,
  storicoResponsabili,
  withTenant,
  type Db,
  type RigaAddetto,
  type RigaResponsabile,
  type Tx,
} from '@haccp/db';
import {
  schemaAddetto,
  schemaDatiAddetto,
  schemaElencoAddetti,
  schemaErrore,
  schemaFiltriAddetti,
  schemaNominaResponsabile,
  schemaParametriTenant,
  schemaResponsabileHaccp,
  type Addetto,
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
const parametriAddetto = z.object({ tenantId: z.uuid(), addettoId: z.uuid() });
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const visibile = (ctx: ContestoRichiesta, a: RigaAddetto) =>
  ctx.sedi === '*' || a.sedi.length === 0 || a.sedi.some((s) => ctx.sedi.includes(s));

async function pubblici(tx: Tx, righe: RigaAddetto[]): Promise<Addetto[]> {
  const nomi = await nomiUtenti(
    tx,
    righe.flatMap((r) => (r.utenteId ? [r.utenteId] : [])),
  );
  return righe.map((r) => ({
    id: r.id,
    nome: r.nome,
    cognome: r.cognome,
    mansione: r.mansione,
    sedi: r.sedi,
    utente: r.utenteId ? { id: r.utenteId, nome: nomi.get(r.utenteId) ?? '' } : null,
    attivo: r.attivo,
    dataCessazione: r.dataCessazione,
  }));
}

const fotografia = (a: RigaAddetto) => ({
  nome: a.nome,
  cognome: a.cognome,
  mansione: a.mansione,
  sedi: a.sedi,
  utenteId: a.utenteId,
  attivo: a.attivo,
  dataCessazione: a.dataCessazione,
});

function responsabilePubblico(r: RigaResponsabile, addetti: RigaAddetto[]) {
  const a = addetti.find((x) => x.id === r.addettoId);
  return {
    id: r.id,
    sedeId: r.sedeId,
    addetto: { id: r.addettoId, nome: a ? `${a.nome} ${a.cognome}` : '' },
    dal: r.dal,
    al: r.al,
  };
}

export function rotteAddetti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** Sedi assegnabili: tutte nell'ambito e con la scrittura dell'anagrafica. */
  async function controllaSedi(tx: Tx, ctx: ContestoRichiesta, sedi: readonly string[]) {
    for (const s of sedi) {
      if (!(await leggiSede(tx, s))) throw nonTrovato();
      richiedi(ctx, 'anagrafica', 'scrittura', s);
    }
  }

  async function controllaUtente(
    tx: Tx,
    ctx: ContestoRichiesta,
    utenteId: string | null | undefined,
    addettoId: string | null,
  ) {
    if (!utenteId) return;
    if (!(await membriAttivi(tx, ctx.tenantId, [utenteId])).has(utenteId)) {
      throw new ErroreApi(422, 'UTENTE_NON_VALIDO', 'L’utente non è un membro attivo dell’azienda');
    }
    const gia = await addettoDiUtente(tx, utenteId);
    if (gia && gia.id !== addettoId) {
      throw new ErroreApi(
        409,
        'UTENTE_GIA_COLLEGATO',
        'L’utente è già collegato a un altro addetto',
      );
    }
  }

  app.get(
    '/addetti',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Addetti (solo attivi, salvo `tutti`) e storico dei Responsabili HACCP',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriAddetti,
        response: { 200: schemaElencoAddetti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const tutti = await elencoAddetti(tx, {});
        const elenco = (
          await elencoAddetti(tx, { q: req.query.q, soloAttivi: !req.query.tutti })
        ).filter((a) => visibile(ctx, a));
        return {
          addetti: await pubblici(tx, elenco),
          responsabili: (await storicoResponsabili(tx)).map((r) => responsabilePubblico(r, tutti)),
        };
      });
    },
  );

  app.post(
    '/addetti',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Nuovo addetto',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiAddetto,
        response: { 201: schemaAddetto, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const a = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaSedi(tx, ctx, b.sedi);
        if (ctx.sedi !== '*' && b.sedi.length === 0) {
          throw new ErroreApi(422, 'SEDE_OBBLIGATORIA', 'Indica almeno una delle tue sedi');
        }
        await controllaUtente(tx, ctx, b.utenteId, null);
        const nuovo = await salvaAddetto(
          tx,
          ctx.tenantId,
          null,
          {
            nome: b.nome,
            cognome: b.cognome,
            mansione: b.mansione ?? null,
            utenteId: b.utenteId ?? null,
            dataCessazione: b.dataCessazione ?? null,
            attivo: b.attivo ?? !b.dataCessazione,
          },
          b.sedi,
        );
        if (!nuovo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'addetto',
          entitaId: nuovo.id,
          dopo: fotografia(nuovo),
        });
        const [p] = await pubblici(tx, [nuovo]);
        if (!p) throw nonTrovato();
        return p;
      });
      return reply.code(201).send(a);
    },
  );

  app.patch(
    '/addetti/:addettoId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Modifica un addetto (sedi, utente collegato, cessazione)',
        security: [{ sessione: [] }],
        params: parametriAddetto,
        body: schemaDatiAddetto.partial(),
        response: { 200: schemaAddetto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiAddetto(tx, req.params.addettoId);
        if (!prima || !visibile(ctx, prima)) throw nonTrovato();
        // Chi vede solo alcune sedi modifica solo addetti che lavorano esclusivamente lì.
        await controllaSedi(tx, ctx, prima.sedi);
        if (b.sedi !== undefined) await controllaSedi(tx, ctx, b.sedi);
        if (b.utenteId !== undefined) await controllaUtente(tx, ctx, b.utenteId, prima.id);
        const dopo = await salvaAddetto(
          tx,
          ctx.tenantId,
          prima.id,
          {
            ...(b.nome !== undefined ? { nome: b.nome } : {}),
            ...(b.cognome !== undefined ? { cognome: b.cognome } : {}),
            ...(b.mansione !== undefined ? { mansione: b.mansione } : {}),
            ...(b.utenteId !== undefined ? { utenteId: b.utenteId } : {}),
            ...(b.dataCessazione !== undefined ? { dataCessazione: b.dataCessazione } : {}),
            ...(b.attivo !== undefined
              ? { attivo: b.attivo }
              : b.dataCessazione
                ? { attivo: false }
                : {}),
          },
          b.sedi,
        );
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'addetto',
          entitaId: prima.id,
          prima: fotografia(prima),
          dopo: fotografia(dopo),
        });
        const [p] = await pubblici(tx, [dopo]);
        if (!p) throw nonTrovato();
        return p;
      });
    },
  );

  app.post(
    '/responsabili-haccp',
    {
      schema: {
        tags: ['anagrafica'],
        summary:
          'Nuovo Responsabile HACCP (aziendale o di una sede) da una data: chiude il precedente',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNominaResponsabile,
        response: { 201: schemaResponsabileHaccp, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { addettoId, sedeId, dal } = req.body;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId ?? undefined);
      // Il Responsabile aziendale lo nomina solo chi vede tutte le sedi.
      if (sedeId === null && ctx.sedi !== '*') {
        throw new ErroreApi(403, 'NEGATO', 'Serve l’accesso a tutte le sedi');
      }
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (sedeId && !(await leggiSede(tx, sedeId))) throw nonTrovato();
        const a = await leggiAddetto(tx, addettoId);
        if (!a || !visibile(ctx, a)) throw nonTrovato();
        if (!a.attivo) {
          throw new ErroreApi(422, 'ADDETTO_NON_ATTIVO', 'L’addetto non è attivo');
        }
        const esito = await nominaResponsabile(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          addettoId,
          dal,
        });
        if (!esito) {
          throw new ErroreApi(
            422,
            'DATA_NON_VALIDA',
            'La data deve essere successiva all’inizio del Responsabile in carica',
          );
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'nomina',
          entitaTipo: 'responsabile_haccp',
          entitaId: esito.nuovo.id,
          sedeId,
          prima: esito.chiuso
            ? { addettoId: esito.chiuso.addettoId, dal: esito.chiuso.dal, al: esito.chiuso.al }
            : null,
          dopo: { addettoId, dal },
        });
        return responsabilePubblico(esito.nuovo, [a]);
      });
      return reply.code(201).send(r);
    },
  );
}
