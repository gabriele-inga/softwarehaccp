/**
 * Scheda del prodotto finito (F-322, corsia B; docs/06) per il piano e il manuale. Lettura con
 * gli stessi permessi delle ricette, scrittura con `config_registri`; solo per i prodotti.
 * Testi liberi dell'operatore, composizione e allergeni dalle ricette, durata e conservazione
 * dall'etichetta. Il PDF è l'export `scheda_prodotto` (un prodotto o tutti quelli attivi).
 * Fonte: docs/ricerche/F-322-scheda-prodotto.md
 */
import {
  audit,
  datiGrafoRicette,
  leggiEtichettaProdotto,
  leggiSchedaProdotto,
  salvaSchedaProdotto,
  withTenant,
  type Db,
  type RigaSchedaProdotto,
  type Tx,
} from '@haccp/db';
import {
  CAMPI_SCHEDA_PRODOTTO,
  componiSchedaProdotto,
  datiEtichettaDaRiga,
  schemaDatiSchedaProdotto,
  schemaErrore,
  schemaSchedaProdotto,
  type CampiSchedaProdotto,
  type SchedaProdotto,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { prodottoDaEtichettare } from '../etichette/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { richiediLetturaRicette } from './rotte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

const campiDi = (r: RigaSchedaProdotto | null): CampiSchedaProdotto | null =>
  r
    ? (Object.fromEntries(CAMPI_SCHEDA_PRODOTTO.map((c) => [c, r[c]])) as CampiSchedaProdotto)
    : null;

/** Scheda composta di un prodotto (la ricetta deve essere un prodotto). */
export async function schedaProdottoDi(tx: Tx, ricettaId: string): Promise<SchedaProdotto> {
  const r = await prodottoDaEtichettare(tx, ricettaId);
  const riga = await leggiSchedaProdotto(tx, r.id);
  const etichetta = await leggiEtichettaProdotto(tx, r.id);
  return componiSchedaProdotto(
    r.id,
    await datiGrafoRicette(tx),
    campiDi(riga),
    etichetta ? datiEtichettaDaRiga(etichetta) : null,
    riga?.aggiornatoIl ?? null,
  );
}

export function rotteSchedaProdotto(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = z.object({ tenantId: z.uuid(), ricettaId: z.uuid() });

  app.get(
    '/ricette/:ricettaId/scheda-prodotto',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Scheda del prodotto finito (descrizione e uso previsto) per il piano',
        security: [{ sessione: [] }],
        params: parametri,
        response: { 200: schemaSchedaProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), (tx) => schedaProdottoDi(tx, req.params.ricettaId));
    },
  );

  app.put(
    '/ricette/:ricettaId/scheda-prodotto',
    {
      schema: {
        tags: ['ricette'],
        summary: 'Salva i testi della scheda prodotto',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaDatiSchedaProdotto,
        response: { 200: schemaSchedaProdotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        const prima = campiDi(await leggiSchedaProdotto(tx, r.id));
        const campi = Object.fromEntries(
          CAMPI_SCHEDA_PRODOTTO.map((c) => [c, b[c]?.trim() || null]),
        ) as CampiSchedaProdotto;
        await salvaSchedaProdotto(tx, ctx.tenantId, r.id, { ...campi, aggiornatoDa: ctx.userId });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'scheda_prodotto',
          entitaId: r.id,
          ...(prima ? { prima } : {}),
          dopo: campi,
        });
        return schedaProdottoDi(tx, r.id);
      });
    },
  );
}
