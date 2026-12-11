/**
 * Impaginazione delle etichette UE di prodotto (F-308, corsia B; docs/06): ordine dei blocchi e
 * corpo del carattere per l'azienda, usati dall'anteprima e dal PDF. Lettura come le ricette,
 * scrittura con `config_registri` e audit. Nessun blocco si nasconde.
 * Fonte: docs/ricerche/F-308-editor-etichette.md
 */
import {
  audit,
  leggiLayoutEtichetta,
  salvaLayoutEtichetta,
  withTenant,
  type Db,
  type RigaLayoutEtichetta,
  type Tx,
} from '@haccp/db';
import {
  ordineCompleto,
  scalaValida,
  schemaDatiLayoutEtichetta,
  schemaErrore,
  schemaLayoutEtichetta,
  schemaParametriTenant,
  type LayoutEtichetta,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

const pubblico = (r: RigaLayoutEtichetta | null): LayoutEtichetta => ({
  ordine: ordineCompleto(r?.ordine ?? null),
  scala: scalaValida(r?.scala),
  standard: r === null,
});

/** Impaginazione dell'azienda (standard se non salvata), per l'anteprima e il worker. */
export async function layoutDi(tx: Tx): Promise<LayoutEtichetta> {
  return pubblico(await leggiLayoutEtichetta(tx));
}

export function rotteLayoutEtichetta(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/etichette/layout',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Impaginazione delle etichette di prodotto (ordine dei blocchi e carattere)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaLayoutEtichetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), layoutDi);
    },
  );

  app.put(
    '/etichette/layout',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Salva l’impaginazione (i blocchi mancanti si aggiungono in coda)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiLayoutEtichetta,
        response: { 200: schemaLayoutEtichetta, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiLayoutEtichetta(tx);
        const ordine = ordineCompleto(req.body.ordine);
        const scala = scalaValida(req.body.scala);
        await salvaLayoutEtichetta(tx, ctx.tenantId, { ordine, scala, aggiornatoDa: ctx.userId });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'layout_etichetta',
          entitaId: ctx.tenantId,
          ...(prima ? { prima: { ordine: prima.ordine, scala: prima.scala } } : {}),
          dopo: { ordine, scala },
        });
        return { ordine, scala, standard: false };
      });
    },
  );
}
