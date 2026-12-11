/**
 * Etichette interne delle preparazioni (F-103, corsia B; docs/06). Durata interna e
 * conservazione per ricetta: lettura come le ricette, scrittura con `config_registri`. La stampa
 * la fa chi registra le preparazioni (`registri` in scrittura sulla sede, anche il Dipendente):
 * si registra nel registro di sede `etichetta_interna` e nell'audit, poi il browser stampa.
 * Fonte: docs/ricerche/F-103-etichette-interne.md
 */
import {
  audit,
  creaEtichettaInterna,
  datiGrafoRicette,
  elencoEtichetteInterne,
  leggiDurataInterna,
  leggiPreparazione,
  leggiRicetta,
  nomiUtenti,
  salvaDurataInterna,
  withTenant,
  type Db,
  type RigaDurataInterna,
  type RigaPreparazione,
  type Tx,
} from '@haccp/db';
import {
  allergeniRicetta,
  costruisciGrafo,
  dataLocale,
  scadenzaInterna,
  schemaDatiDurataInterna,
  schemaDurataInterna,
  schemaErrore,
  schemaEtichettaInterna,
  schemaParametriSede,
  schemaPropostaEtichettaInterna,
  schemaRegistroEtichetteInterne,
  schemaRichiestaEtichettaInterna,
  type DurataInterna,
  type PropostaEtichettaInterna,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { richiediLetturaRicette } from './rotte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const durataPubblica = (ricettaId: string, d: RigaDurataInterna | null): DurataInterna => ({
  ricettaId,
  giorni: d?.giorni ?? null,
  conservazione: d?.conservazione ?? null,
});

async function preparazioneDellaSede(tx: Tx, sedeId: string, id: string) {
  const p = await leggiPreparazione(tx, id);
  if (p?.sedeId !== sedeId) throw nonTrovato();
  return p;
}

/** Dati proposti per la stampa: durata e conservazione della ricetta, allergeni dall'albero. */
async function proposta(tx: Tx, p: RigaPreparazione): Promise<PropostaEtichettaInterna> {
  const d = p.ricettaId ? await leggiDurataInterna(tx, p.ricettaId) : null;
  const giorni = d?.giorni ?? null;
  let allergeni = { contiene: [], tracce: [], completo: false } as Pick<
    PropostaEtichettaInterna,
    'contiene' | 'tracce' | 'completo'
  >;
  if (p.ricettaId) {
    const g = costruisciGrafo(await datiGrafoRicette(tx));
    const a = allergeniRicetta(p.ricettaId, g.ricette, g.materie);
    allergeni = { contiene: a.contiene, tracce: a.tracce, completo: a.completo };
  }
  return {
    preparazioneId: p.id,
    nome: p.nome,
    lottoInterno: p.lottoInterno,
    preparataIl: p.preparataIl.toISOString(),
    scadenza: scadenzaInterna(dataLocale(p.preparataIl), giorni),
    conservazione: d?.conservazione ?? null,
    giorni,
    ...allergeni,
  };
}

export function rotteEtichetteInterne(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRicetta = z.object({ tenantId: z.uuid(), ricettaId: z.uuid() });
  const parametriPreparazione = schemaParametriSede.extend({ preparazioneId: z.uuid() });

  app.get(
    '/ricette/:ricettaId/durata-interna',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Durata interna e conservazione per le etichette delle preparazioni',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        response: { 200: schemaDurataInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRicetta(tx, req.params.ricettaId);
        if (!r) throw nonTrovato();
        return durataPubblica(r.id, await leggiDurataInterna(tx, r.id));
      });
    },
  );

  app.put(
    '/ricette/:ricettaId/durata-interna',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Salva durata interna e conservazione (vuote = da scrivere sull’etichetta)',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        body: schemaDatiDurataInterna,
        response: { 200: schemaDurataInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiRicetta(tx, req.params.ricettaId);
        if (!r) throw nonTrovato();
        const prima = await leggiDurataInterna(tx, r.id);
        const campi = {
          giorni: req.body.giorni,
          conservazione: req.body.conservazione || null,
        };
        const d = await salvaDurataInterna(tx, ctx.tenantId, r.id, {
          ...campi,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'durata_interna',
          entitaId: r.id,
          ...(prima ? { prima: { giorni: prima.giorni, conservazione: prima.conservazione } } : {}),
          dopo: campi,
        });
        return durataPubblica(r.id, d);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/preparazioni/:preparazioneId/etichetta-interna',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Dati proposti per l’etichetta interna di una preparazione',
        security: [{ sessione: [] }],
        params: parametriPreparazione,
        response: { 200: schemaPropostaEtichettaInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) =>
        proposta(tx, await preparazioneDellaSede(tx, req.params.sedeId, req.params.preparazioneId)),
      );
    },
  );

  app.post(
    '/sedi/:sedeId/preparazioni/:preparazioneId/etichette-interne',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registra la stampa delle etichette interne di una preparazione',
        security: [{ sessione: [] }],
        params: parametriPreparazione,
        body: schemaRichiestaEtichettaInterna,
        response: { 201: schemaEtichettaInterna, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, preparazioneId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const b = req.body;
      const etichetta = await withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await preparazioneDellaSede(tx, sedeId, preparazioneId);
        const { giorni, ...base } = await proposta(tx, p);
        const riga = await creaEtichettaInterna(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          preparazioneId: p.id,
          copie: b.copie,
          scadenza: b.scadenza === undefined ? base.scadenza : b.scadenza,
          conservazione:
            b.conservazione === undefined ? base.conservazione : b.conservazione || null,
          stampataDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'etichetta_interna',
          entitaId: riga.id,
          sedeId,
          dopo: {
            preparazioneId: p.id,
            lottoInterno: p.lottoInterno,
            copie: riga.copie,
            scadenza: riga.scadenza,
            conservazione: riga.conservazione,
            giorniRicetta: giorni,
          },
        });
        const nomi = await nomiUtenti(tx, [ctx.userId]);
        return {
          ...base,
          id: riga.id,
          sedeId,
          copie: riga.copie,
          scadenza: riga.scadenza,
          conservazione: riga.conservazione,
          operatore: nomi.get(ctx.userId) ?? '',
          stampataIl: riga.stampataIl.toISOString(),
        };
      });
      return reply.code(201).send(etichetta);
    },
  );

  app.get(
    '/sedi/:sedeId/etichette-interne',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registro delle etichette interne stampate nella sede, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: z.object({ preparazioneId: z.uuid().optional() }),
        response: { 200: schemaRegistroEtichetteInterne, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoEtichetteInterne(tx, req.params.sedeId, {
          preparazioneId: req.query.preparazioneId,
        });
        const nomi = await nomiUtenti(
          tx,
          righe.map((r) => r.etichetta.stampataDa),
        );
        return {
          etichette: righe.map((r) => ({
            id: r.etichetta.id,
            sedeId: r.etichetta.sedeId,
            preparazioneId: r.etichetta.preparazioneId,
            nome: r.nome,
            lottoInterno: r.lottoInterno,
            preparataIl: r.preparataIl.toISOString(),
            copie: r.etichetta.copie,
            scadenza: r.etichetta.scadenza,
            conservazione: r.etichetta.conservazione,
            operatore: nomi.get(r.etichetta.stampataDa) ?? '',
            stampataIl: r.etichetta.stampataIl.toISOString(),
          })),
        };
      });
    },
  );
}
