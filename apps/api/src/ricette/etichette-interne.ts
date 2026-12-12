/**
 * Etichette interne delle preparazioni (F-103, corsia B; docs/06). Durata interna e
 * conservazione per ricetta: lettura come le ricette, scrittura con `config_registri`. La stampa
 * la fa chi registra le preparazioni (`registri` in scrittura sulla sede, anche il Dipendente):
 * si registra nel registro di sede `etichetta_interna` e nell'audit, poi il browser stampa.
 * F-144: etichetta di produzione e di abbattimento: operatore, lotti di origine, registrazione
 * «Abbattimento e bonifica» (F-147) della sede; campi facoltativi scelti dall'azienda
 * (`config_registri`).
 * F-146: la prima stampa apre (o riapre) la giacenza della preparazione con la scadenza
 * stampata; la ristampa no (stesse etichette, stessa giacenza).
 * Fonti: docs/ricerche/F-103-etichette-interne.md, docs/ricerche/F-144-etichette-abbattimento.md
 */
import {
  audit,
  creaEtichettaInterna,
  datiGrafoRicette,
  elencoEtichetteInterne,
  ingredientiDi,
  leggiCampiEtichettaInterna,
  leggiDurataInterna,
  leggiEtichettaInterna,
  leggiFormatoStampa,
  leggiPreparazione,
  leggiRicetta,
  nomiUtenti,
  registraGiacenza,
  registrazioniAbbattimento,
  salvaCampiEtichettaInterna,
  salvaDurataInterna,
  withTenant,
  type Db,
  type RigaDurataInterna,
  type RigaPreparazione,
  type Tx,
} from '@haccp/db';
import {
  abbattimentoDaValori,
  allergeniRicetta,
  campiEtichettaInterna,
  costruisciGrafo,
  dataLocale,
  scadenzaInterna,
  schemaDatiDurataInterna,
  schemaDatiImpostazioniEtichettaInterna,
  schemaDurataInterna,
  schemaErrore,
  schemaEtichettaInterna,
  schemaImpostazioniEtichettaInterna,
  schemaParametriSede,
  schemaParametriTenant,
  schemaPropostaEtichettaInterna,
  schemaRegistroEtichetteInterne,
  schemaRichiestaEtichettaInterna,
  schemaRichiestaRistampaEtichetta,
  type AbbattimentoEtichetta,
  type DurataInterna,
  type FormatoStampa,
  type PropostaEtichettaInterna,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { formatoPerStampa, formatoPubblico } from '../etichette/formati.js';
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

/** Giorni all'indietro per proporre le registrazioni di abbattimento (scelta d'interfaccia). */
const GIORNI_ABBATTIMENTI_RECENTI = 30;

const abbattimentoDi = (r: { id: string; valori: unknown }): AbbattimentoEtichetta =>
  abbattimentoDaValori(
    r.id,
    r.valori && typeof r.valori === 'object' ? (r.valori as Record<string, unknown>) : {},
  );

/**
 * Dati proposti per la stampa: durata e conservazione della ricetta, allergeni dall'albero,
 * operatore e lotti della preparazione, abbattimenti recenti della sede (F-144).
 */
async function proposta(
  tx: Tx,
  p: RigaPreparazione,
): Promise<Omit<PropostaEtichettaInterna, 'abbattimenti'>> {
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
  const nomi = await nomiUtenti(tx, [p.creatoDa]);
  const lotti = (await ingredientiDi(tx, p.id))
    .map((i) => i.codiceLotto ?? i.lottoInterno)
    .filter((c): c is string => c !== null);
  return {
    preparazioneId: p.id,
    nome: p.nome,
    lottoInterno: p.lottoInterno,
    preparataIl: p.preparataIl.toISOString(),
    scadenza: scadenzaInterna(dataLocale(p.preparataIl), giorni),
    conservazione: d?.conservazione ?? null,
    giorni,
    ...allergeni,
    preparataDa: nomi.get(p.creatoDa) ?? '',
    lottiOrigine: [...new Set(lotti)],
    abbattimento: null,
    campi: campiEtichettaInterna(await leggiCampiEtichettaInterna(tx)),
  };
}

export function rotteEtichetteInterne(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRicetta = z.object({ tenantId: z.uuid(), ricettaId: z.uuid() });
  const parametriPreparazione = schemaParametriSede.extend({ preparazioneId: z.uuid() });

  app.get(
    '/etichette-interne/impostazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Campi facoltativi stampati sulle etichette interne (senza impostazioni: tutti)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaImpostazioniEtichettaInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        campi: campiEtichettaInterna(await leggiCampiEtichettaInterna(tx)),
      }));
    },
  );

  app.put(
    '/etichette-interne/impostazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Sceglie i campi facoltativi delle etichette interne',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiImpostazioniEtichettaInterna,
        response: { 200: schemaImpostazioniEtichettaInterna, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const salvati = await leggiCampiEtichettaInterna(tx);
        const prima = campiEtichettaInterna(salvati);
        const campi = campiEtichettaInterna(req.body.campi);
        await salvaCampiEtichettaInterna(tx, ctx.tenantId, campi, ctx.userId);
        await audit(tx, contestoAudit(ctx), {
          azione: salvati ? 'modifica' : 'crea',
          entitaTipo: 'impostazioni_etichetta_interna',
          entitaId: ctx.tenantId,
          prima: { campi: prima },
          dopo: { campi },
        });
        return { campi };
      });
    },
  );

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
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const p = await preparazioneDellaSede(tx, req.params.sedeId, req.params.preparazioneId);
        const da = new Date(Date.now() - GIORNI_ABBATTIMENTI_RECENTI * 86_400_000);
        return {
          ...(await proposta(tx, p)),
          abbattimenti: (await registrazioniAbbattimento(tx, p.sedeId, { da })).map(abbattimentoDi),
        };
      });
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
        let abbattimento: AbbattimentoEtichetta | null = null;
        if (b.registrazioneId) {
          const [r] = await registrazioniAbbattimento(tx, sedeId, { id: b.registrazioneId });
          if (!r)
            throw new ErroreApi(
              422,
              'ABBATTIMENTO_NON_VALIDO',
              'Registrazione di abbattimento non trovata in questa sede (o sostituita da una correzione)',
            );
          abbattimento = abbattimentoDi(r);
        }
        const formato = b.formatoId ? await formatoPerStampa(tx, b.formatoId) : null;
        const riga = await creaEtichettaInterna(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          preparazioneId: p.id,
          copie: b.copie,
          scadenza: b.scadenza === undefined ? base.scadenza : b.scadenza,
          conservazione:
            b.conservazione === undefined ? base.conservazione : b.conservazione || null,
          registrazioneId: abbattimento?.registrazioneId ?? null,
          formatoId: formato?.id ?? null,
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
            registrazioneId: riga.registrazioneId,
            formatoId: riga.formatoId,
          },
        });
        // F-146: la preparazione etichettata entra (o torna) in giacenza con questa scadenza.
        const giacenza = await registraGiacenza(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          preparazioneId: p.id,
          scadenza: riga.scadenza,
          conservazione: riga.conservazione,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'registra',
          entitaTipo: 'giacenza_etichettata',
          entitaId: giacenza.id,
          sedeId,
          dopo: { preparazioneId: p.id, scadenza: giacenza.scadenza, stato: giacenza.stato },
        });
        const nomi = await nomiUtenti(tx, [ctx.userId]);
        return {
          ...base,
          id: riga.id,
          sedeId,
          copie: riga.copie,
          scadenza: riga.scadenza,
          conservazione: riga.conservazione,
          abbattimento,
          operatore: nomi.get(ctx.userId) ?? '',
          stampataIl: riga.stampataIl.toISOString(),
          formato,
          ristampaDi: null,
        };
      });
      return reply.code(201).send(etichetta);
    },
  );

  app.post(
    '/sedi/:sedeId/etichette-interne/:etichettaId/ristampa',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Ristampa una stampa del registro (stessi dati, nuova riga nel registro e audit)',
        security: [{ sessione: [] }],
        params: schemaParametriSede.extend({ etichettaId: z.uuid() }),
        body: schemaRichiestaRistampaEtichetta,
        response: { 201: schemaEtichettaInterna, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, etichettaId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const b = req.body;
      const etichetta = await withTenant(db, contestoDb(ctx), async (tx) => {
        const originale = await leggiEtichettaInterna(tx, sedeId, etichettaId);
        if (!originale) throw nonTrovato();
        const p = await preparazioneDellaSede(tx, sedeId, originale.preparazioneId);
        const base = await proposta(tx, p);
        // Formato: quello scelto ora, altrimenti quello della stampa originale se ancora c'è.
        let formato: FormatoStampa | null = null;
        if (b.formatoId) formato = await formatoPerStampa(tx, b.formatoId);
        else if (b.formatoId === undefined && originale.formatoId) {
          const f = await leggiFormatoStampa(tx, originale.formatoId, { soloAttivo: true });
          formato = f ? formatoPubblico(f) : null;
        }
        // L'abbattimento resta quello registrato, se non è stato sostituito da una correzione.
        const [r] = originale.registrazioneId
          ? await registrazioniAbbattimento(tx, sedeId, { id: originale.registrazioneId })
          : [];
        const riga = await creaEtichettaInterna(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          preparazioneId: p.id,
          copie: b.copie,
          scadenza: originale.scadenza,
          conservazione: originale.conservazione,
          registrazioneId: originale.registrazioneId,
          formatoId: formato?.id ?? null,
          ristampaDi: originale.ristampaDi ?? originale.id,
          stampataDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'ristampa',
          entitaTipo: 'etichetta_interna',
          entitaId: riga.id,
          sedeId,
          dopo: {
            ristampaDi: riga.ristampaDi,
            preparazioneId: p.id,
            lottoInterno: p.lottoInterno,
            copie: riga.copie,
            scadenza: riga.scadenza,
            formatoId: riga.formatoId,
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
          abbattimento: r ? abbattimentoDi(r) : null,
          operatore: nomi.get(ctx.userId) ?? '',
          stampataIl: riga.stampataIl.toISOString(),
          formato,
          ristampaDi: riga.ristampaDi,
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
            registrazioneId: r.etichetta.registrazioneId,
            formatoId: r.etichetta.formatoId,
            ristampaDi: r.etichetta.ristampaDi,
            operatore: nomi.get(r.etichetta.stampataDa) ?? '',
            stampataIl: r.etichetta.stampataIl.toISOString(),
          })),
        };
      });
    },
  );
}
