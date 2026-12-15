/**
 * Scorta minima delle materie prime per sede (F-241, docs/06). Minimo e unità decisi
 * dall'azienda (nessun default). Giacenza = somma dei residui dei lotti disponibili della sede
 * (non esauriti, né bloccati, né scaduti — collaudo M-04: ricevuto meno il consumato nei lotti di produzione, come «Lotti in
 * scadenza» del cruscotto, issue #186) nella stessa unità del minimo; i lotti già consumati del
 * tutto non contano, quelli con altra unità o senza quantità sono "non confrontabili".
 * Lettura con `registri` in lettura sulla sede (come la giacenza dei lotti); impostare o togliere
 * il minimo con `anagrafica` in scrittura sulla sede. Ogni modifica va nell'audit log.
 */
import {
  audit,
  eliminaScortaMinima,
  elencoScorteMinime,
  leggiMateriaPrima,
  leggiScortaMinima,
  residuiLottiMateria,
  salvaScortaMinima,
  withTenant,
  type Db,
  type RigaScortaMinima,
  type Tx,
} from '@haccp/db';
import {
  calcolaScorta,
  dataLocale,
  lottoScaduto,
  schemaDatiScortaMinima,
  schemaElencoScorte,
  schemaErrore,
  schemaFiltriScorte,
  schemaParametriSede,
  schemaScortaMateria,
  type ScortaMateria,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

type Lotti = Awaited<ReturnType<typeof residuiLottiMateria>>;

/** Scorte minime della sede con la giacenza calcolata (anche per il cruscotto, F-250). */
export async function scorteDellaSede(tx: Tx, sedeId: string): Promise<ScortaMateria[]> {
  const righe = await elencoScorteMinime(tx, sedeId);
  const lotti = await residuiLottiMateria(
    tx,
    sedeId,
    righe.map((r) => r.scorta.materiaPrimaId),
  );
  const oggi = dataLocale(new Date());
  return righe.map((r) =>
    scortaPubblica(r.scorta, { nome: r.materia, attiva: r.attiva }, lotti, oggi),
  );
}

function scortaPubblica(
  s: RigaScortaMinima,
  materia: { nome: string; attiva: boolean },
  lotti: Lotti,
  oggi: string,
): ScortaMateria {
  const c = calcolaScorta(
    s,
    lotti
      // Come il cruscotto: un lotto consumato del tutto non è più disponibile. Collaudo M-04:
      // nemmeno un lotto scaduto (giorno locale Europe/Rome, stessa regola della proposta FEFO).
      .filter(
        (l) =>
          l.materiaPrimaId === s.materiaPrimaId &&
          (l.residuo === null || l.residuo > 0) &&
          !lottoScaduto(l.scadenza, oggi),
      )
      .map((l) => ({ quantita: l.residuo, unita: l.unita, esaurito: false })),
  );
  return {
    materiaPrimaId: s.materiaPrimaId,
    materia: materia.nome,
    attiva: materia.attiva,
    minimo: s.minimo,
    unita: s.unita,
    ...c,
    aggiornatoIl: s.aggiornatoIl.toISOString(),
  };
}

/** Nell'audit solo i dati inseriti. */
const datiAudit = (s: RigaScortaMinima) => ({
  materiaPrimaId: s.materiaPrimaId,
  minimo: s.minimo,
  unita: s.unita,
});

export function rotteScorte(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriMateria = schemaParametriSede.extend({ materiaId: z.uuid() });

  app.get(
    '/sedi/:sedeId/scorte-minime',
    {
      schema: {
        tags: ['lotti'],
        summary:
          'Scorte minime della sede con la giacenza (solo le materie attive sotto scorta con `sottoScorta=true`)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriScorte,
        response: { 200: schemaElencoScorte, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const scorte = await withTenant(db, contestoDb(ctx), (tx) => scorteDellaSede(tx, sedeId));
      return {
        scorte:
          req.query.sottoScorta === true ? scorte.filter((s) => s.attiva && s.sottoScorta) : scorte,
      };
    },
  );

  app.put(
    '/sedi/:sedeId/scorte-minime/:materiaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Imposta o aggiorna la scorta minima di una materia prima nella sede',
        security: [{ sessione: [] }],
        params: parametriMateria,
        body: schemaDatiScortaMinima,
        response: { 200: schemaScortaMateria, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, materiaId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await leggiMateriaPrima(tx, materiaId);
        if (!m) throw nonTrovato();
        const prima = await leggiScortaMinima(tx, sedeId, m.id);
        const riga = await salvaScortaMinima(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          materiaPrimaId: m.id,
          minimo: req.body.minimo,
          unita: req.body.unita,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'scorta_minima_materia',
          entitaId: riga.id,
          sedeId,
          prima: prima ? datiAudit(prima) : undefined,
          dopo: datiAudit(riga),
        });
        return scortaPubblica(
          riga,
          m,
          await residuiLottiMateria(tx, sedeId, [m.id]),
          dataLocale(new Date()),
        );
      });
    },
  );

  app.delete(
    '/sedi/:sedeId/scorte-minime/:materiaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Toglie la scorta minima di una materia prima nella sede',
        security: [{ sessione: [] }],
        params: parametriMateria,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, materiaId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiScortaMinima(tx, sedeId, materiaId);
        if (!prima) throw nonTrovato();
        await eliminaScortaMinima(tx, prima.id);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'scorta_minima_materia',
          entitaId: prima.id,
          sedeId,
          prima: datiAudit(prima),
        });
      });
      return reply.code(204).send(null);
    },
  );
}
