/**
 * F-245: cruscotto di produzione e tracciabilità della sede (docs/06). Indicatori degli ultimi
 * 30 giorni, lotti prodotti al giorno e lotti in scadenza entro N giorni scelti dall'utente.
 * Riquadro «Sotto scorta» dalle scorte minime di F-241 (F-250).
 * Sola lettura con `registri` sulla sede (come le statistiche, F-208): nessuna voce di audit.
 */
import {
  elencoLottiProduzione,
  indicatoriProduzione,
  lottiMateriaPrimaConResiduo,
  lottiProdottiAlGiorno,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  GIORNI_FINESTRA_PRODUZIONE,
  inizioFinestra,
  schemaCruscottoProduzione,
  schemaErrore,
  schemaFiltriCruscottoProduzione,
  schemaParametriSede,
  scadeEntro,
  serieLottiAlGiorno,
  type CruscottoProduzione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { contesto, contestoDb, richiedi } from '../tenant/ambito.js';
import { scorteDellaSede } from './scorte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
const oggiRoma = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });

export function rotteCruscottoProduzione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/cruscotto-produzione',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Cruscotto di produzione e tracciabilità della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriCruscottoProduzione,
        response: { 200: schemaCruscottoProduzione, ...errori },
      },
    },
    async (req): Promise<CruscottoProduzione> => {
      const { sedeId } = req.params;
      const { giorni } = req.query;
      const ctx = contesto(req);
      richiedi(ctx, 'report', 'lettura', sedeId);
      const oggi = oggiRoma();
      const dal = inizioFinestra(oggi, GIORNI_FINESTRA_PRODUZIONE);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const indicatori = await indicatoriProduzione(tx, sedeId, dal);
        const materie = (await lottiMateriaPrimaConResiduo(tx, sedeId)).filter(
          (l) => l.residuo === null || l.residuo > 0,
        );
        const prodotti = (await elencoLottiProduzione(tx, sedeId)).filter(
          (r) => (r.lotto.stato === 'aperto' || r.lotto.stato === 'rilasciato') && r.residuo > 0,
        );
        const inScadenza = [
          ...materie
            .filter((l) => scadeEntro(l.scadenza, oggi, giorni))
            .map((l) => ({
              tipo: 'materia' as const,
              id: l.id,
              codice: l.codice,
              nome: l.materia,
              scadenza: l.scadenza ?? '',
              residuo: l.residuo,
              unita: l.unita,
            })),
          ...prodotti
            .filter((r) => scadeEntro(r.lotto.scadenza, oggi, giorni))
            .map((r) => ({
              tipo: 'prodotto' as const,
              id: r.lotto.id,
              codice: r.lotto.codice,
              nome: r.prodotto,
              scadenza: r.lotto.scadenza ?? '',
              residuo: r.residuo,
              unita: r.lotto.unita,
            })),
        ]
          .map((l) => ({ ...l, scaduto: l.scadenza < oggi }))
          .sort((a, b) => a.scadenza.localeCompare(b.scadenza) || a.codice.localeCompare(b.codice));
        return {
          oggi,
          dal,
          giorniScadenze: giorni,
          indicatori: { ...indicatori, lottiMateriaDisponibili: materie.length },
          lottiAlGiorno: serieLottiAlGiorno(
            dal,
            oggi,
            await lottiProdottiAlGiorno(tx, sedeId, dal),
          ),
          inScadenza,
          // F-250: materie attive sotto la scorta minima (F-241), dalla più scoperta.
          sottoScorta: (await scorteDellaSede(tx, sedeId))
            .filter((s) => s.attiva && s.sottoScorta)
            .map((s) => ({
              materiaPrimaId: s.materiaPrimaId,
              materia: s.materia,
              giacenza: s.giacenza,
              minimo: s.minimo,
              unita: s.unita,
              lottiNonConfrontabili: s.lottiNonConfrontabili,
            }))
            .sort(
              (a, b) =>
                a.giacenza / a.minimo - b.giacenza / b.minimo || a.materia.localeCompare(b.materia),
            ),
        };
      });
    },
  );
}
