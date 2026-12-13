/**
 * F-207: food cost dei prodotti (docs/06). Lettura con `anagrafica` in lettura (i costi delle
 * materie prime sono anagrafica), parametri con `anagrafica` in scrittura e audit. Il costo delle
 * materie prime viene dall'ultimo arrivo (`lotto_costo`) o, se non c'è, dalla scheda (F-301).
 */
import {
  audit,
  composizioneDi,
  elencoParametriFoodCost,
  elencoRicette,
  elencoSchedeMaterie,
  leggiRicetta,
  salvaParametriFoodCost,
  ultimiCostiMaterie,
  withTenant,
  type Db,
  type RigaFoodCostProdotto,
  type Tx,
} from '@haccp/db';
import {
  euroAiCentesimi,
  foodCost,
  PARAMETRI_FOOD_COST_VUOTI,
  percentualeAlDecimo,
  schemaElencoFoodCost,
  schemaErrore,
  schemaParametriFoodCost,
  schemaVoceFoodCost,
  type CostoMateria,
  type DatiCosto,
  type ParametriFoodCost,
  type RicettaCosto,
  type UnitaCostoLotto,
  type VoceFoodCost,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

const parametriDi = (r: RigaFoodCostProdotto | undefined): ParametriFoodCost =>
  r
    ? {
        manodoperaKg: r.manodoperaKg,
        energiaKg: r.energiaKg,
        speseGeneraliPerc: r.speseGeneraliPerc,
        imballoPezzo: r.imballoPezzo,
        etichettaPezzo: r.etichettaPezzo,
        margineObiettivoPerc: r.margineObiettivoPerc,
        ivaPerc: r.ivaPerc,
        prezzoAttuale: r.prezzoAttuale,
      }
    : PARAMETRI_FOOD_COST_VUOTI;

/** Ricette attive, materie prime con costo e parametri: tutto ciò che serve al calcolo. */
async function datiFoodCost(tx: Tx) {
  const ricette = await elencoRicette(tx);
  const composizioni = await composizioneDi(
    tx,
    ricette.map((r) => r.id),
  );
  const mappaRicette = new Map<string, RicettaCosto>(
    ricette.map((r) => [
      r.id,
      {
        nome: r.nome,
        composizione: composizioni.filter((c) => c.ricettaId === r.id),
        resaPercentuale: r.resaPercentuale,
        pesoPorzioneG: r.pesoPorzioneG,
      },
    ]),
  );
  const ultimi = await ultimiCostiMaterie(tx);
  const materie = new Map<string, CostoMateria>(
    (await elencoSchedeMaterie(tx, true)).map(({ materia, scheda }) => {
      const arrivo = ultimi.get(materia.id);
      const daScheda =
        scheda?.costoAcquisto != null && scheda.costoUnita
          ? { importo: scheda.costoAcquisto, unita: scheda.costoUnita as UnitaCostoLotto }
          : null;
      return [
        materia.id,
        {
          nome: materia.nome,
          costo: arrivo
            ? { ...arrivo, fonte: 'arrivo' as const }
            : daScheda
              ? { ...daScheda, fonte: 'scheda' as const }
              : null,
          pesoUnitarioG: scheda?.pesoUnitarioG ?? null,
          densitaGMl: scheda?.densitaGMl ?? null,
        },
      ];
    }),
  );
  const parametri = new Map((await elencoParametriFoodCost(tx)).map((p) => [p.ricettaId, p]));
  return { ricette, dati: { ricette: mappaRicette, materie } satisfies DatiCosto, parametri };
}

function voce(id: string, nome: string, dati: DatiCosto, p: ParametriFoodCost): VoceFoodCost {
  const f = foodCost(id, dati, p);
  return {
    ricettaId: id,
    nome,
    unitaVendita: f.unitaVendita,
    costoMaterieKg: euroAiCentesimi(f.costoMaterieKg),
    costoKg: euroAiCentesimi(f.costoKg),
    costoUnita: euroAiCentesimi(f.costoUnita),
    foodCostPerc: percentualeAlDecimo(f.foodCostPerc),
    margineRealePerc: percentualeAlDecimo(f.margineRealePerc),
    prezzoConsigliato: euroAiCentesimi(f.prezzoConsigliato),
    sottoObiettivo: f.sottoObiettivo,
    incompleto: f.costoUnita === null || f.mancanze.length > 0,
    mancanze: f.mancanze,
    parametriMancanti: f.parametriMancanti,
    parametri: p,
  };
}

export function rotteFoodCost(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/food-cost',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Food cost, margine e prezzo consigliato dei prodotti',
        security: [{ sessione: [] }],
        response: { 200: schemaElencoFoodCost, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { ricette, dati, parametri } = await datiFoodCost(tx);
        return {
          prodotti: ricette
            .filter((r) => r.tipo === 'prodotto')
            .map((r) => voce(r.id, r.nome, dati, parametriDi(parametri.get(r.id)))),
        };
      });
    },
  );

  app.put(
    '/food-cost/:ricettaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Parametri del food cost di un prodotto',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), ricettaId: z.uuid() }),
        body: schemaParametriFoodCost,
        response: { 200: schemaVoceFoodCost, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const ricetta = await leggiRicetta(tx, req.params.ricettaId);
        if (!ricetta?.attiva) throw new ErroreApi(404, 'NON_TROVATO', 'Prodotto non trovato');
        const { prima } = await salvaParametriFoodCost(tx, {
          tenantId: ctx.tenantId,
          ricettaId: ricetta.id,
          ...req.body,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'food_cost_prodotto',
          entitaId: ricetta.id,
          prima: prima ? parametriDi(prima) : null,
          dopo: req.body,
        });
        const { dati } = await datiFoodCost(tx);
        return voce(ricetta.id, ricetta.nome, dati, req.body);
      });
    },
  );
}
