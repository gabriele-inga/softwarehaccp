/**
 * Giacenze etichettate (F-146, corsia B; docs/06): alimenti etichettati in giacenza nella sede
 * con la loro scadenza, chiusi con «consumata» o «eliminata». Lettura e chiusura come i
 * registri della sede (anche il Dipendente); l'anticipo dell'avviso «in scadenza» lo sceglie
 * chi configura i registri (`config_registri`), senza valore predefinito. Lo stato della
 * scadenza si calcola sul giorno di Europe/Rome.
 */
import {
  audit,
  chiudiGiacenza,
  elencoGiacenze,
  leggiGiacenza,
  leggiPreavvisoGiacenze,
  nomiUtenti,
  salvaPreavvisoGiacenze,
  withTenant,
  type Db,
  type RigaElencoGiacenze,
} from '@haccp/db';
import {
  dataLocale,
  schemaElencoGiacenze,
  schemaErrore,
  schemaEsitoGiacenza,
  schemaFiltriGiacenze,
  schemaGiacenza,
  schemaImpostazioniGiacenze,
  schemaParametriSede,
  schemaParametriTenant,
  statoGiacenza,
  type Giacenza,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};

export function pubblica(
  r: RigaElencoGiacenze,
  preavviso: number | null,
  adesso: Date,
  nomi: Map<string, string>,
): Giacenza {
  const g = r.giacenza;
  return {
    id: g.id,
    preparazioneId: g.preparazioneId,
    nome: r.nome,
    lottoInterno: r.lottoInterno,
    preparataIl: r.preparataIl.toISOString(),
    scadenza: g.scadenza,
    conservazione: g.conservazione,
    stato: g.stato as Giacenza['stato'],
    // Una giacenza chiusa non scade più: lo stato vale solo per quelle aperte.
    statoScadenza:
      g.stato === 'in_giacenza' ? statoGiacenza(g.scadenza, preavviso, adesso) : 'nessuna',
    nota: g.nota,
    chiusaIl: g.chiusaIl?.toISOString() ?? null,
    chiusaDa: g.chiusaDa ? (nomi.get(g.chiusaDa) ?? '') : null,
  };
}

export function rotteGiacenze(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriGiacenza = schemaParametriSede.extend({ giacenzaId: z.uuid() });

  app.get(
    '/sedi/:sedeId/giacenze',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Alimenti etichettati in giacenza nella sede (o chiusi), con lo stato di scadenza',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriGiacenze,
        response: { 200: schemaElencoGiacenze, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura', req.params.sedeId);
      const adesso = new Date();
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const preavviso = await leggiPreavvisoGiacenze(tx);
        const righe = await elencoGiacenze(tx, req.params.sedeId, {
          aperte: req.query.stato === 'aperte',
        });
        const nomi = await nomiUtenti(
          tx,
          righe.flatMap((r) => (r.giacenza.chiusaDa ? [r.giacenza.chiusaDa] : [])),
        );
        return {
          oggi: dataLocale(adesso),
          preavvisoGiorni: preavviso,
          giacenze: righe.map((r) => pubblica(r, preavviso, adesso, nomi)),
        };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/giacenze/:giacenzaId/esito',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Segna un alimento etichettato come consumato o eliminato',
        security: [{ sessione: [] }],
        params: parametriGiacenza,
        body: schemaEsitoGiacenza,
        response: { 200: schemaGiacenza, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, giacenzaId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const adesso = new Date();
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiGiacenza(tx, sedeId, giacenzaId);
        if (!prima) throw new ErroreApi(404, 'NON_TROVATO', 'Giacenza non trovata');
        const chiusa = await chiudiGiacenza(tx, giacenzaId, {
          stato: req.body.esito,
          nota: req.body.nota,
          chiusaDa: ctx.userId,
        });
        if (!chiusa)
          throw new ErroreApi(
            409,
            'GIACENZA_CHIUSA',
            'Questo alimento è già stato segnato come consumato o eliminato',
          );
        await audit(tx, contestoAudit(ctx), {
          azione: 'stato',
          entitaTipo: 'giacenza_etichettata',
          entitaId: chiusa.id,
          sedeId,
          prima: { stato: prima.giacenza.stato },
          dopo: {
            stato: chiusa.stato,
            nota: chiusa.nota,
            preparazioneId: chiusa.preparazioneId,
            lottoInterno: prima.lottoInterno,
            scadenza: chiusa.scadenza,
          },
        });
        const dopo = await leggiGiacenza(tx, sedeId, giacenzaId);
        if (!dopo) throw new Error('giacenza sparita');
        return pubblica(dopo, null, adesso, await nomiUtenti(tx, [ctx.userId]));
      });
    },
  );

  app.get(
    '/giacenze/impostazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Anticipo dell’avviso «in scadenza» delle giacenze (nullo = solo lo scaduto)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaImpostazioniGiacenze, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        preavvisoGiorni: await leggiPreavvisoGiacenze(tx),
      }));
    },
  );

  app.put(
    '/giacenze/impostazioni',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Sceglie l’anticipo dell’avviso «in scadenza» delle giacenze',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaImpostazioniGiacenze,
        response: { 200: schemaImpostazioniGiacenze, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiPreavvisoGiacenze(tx);
        const { preavvisoGiorni } = req.body;
        await salvaPreavvisoGiacenze(tx, ctx.tenantId, preavvisoGiorni, ctx.userId);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'impostazioni_giacenze',
          entitaId: ctx.tenantId,
          prima: { preavvisoGiorni: prima },
          dopo: { preavvisoGiorni },
        });
        return { preavvisoGiorni };
      });
    },
  );
}
