/**
 * F-106: durate di conservazione per categoria (vuote = illimitate) e report dei dati "oltre il
 * periodo". Nessuna cancellazione: archivio e cancellazione per periodo sono F-248/F-249.
 * Lettura con `audit` in lettura; modifica solo dall'Amministratore, con audit.
 */
import {
  audit,
  contaOltreConservazione,
  regoleConservazione,
  salvaRegolaConservazione,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  CATEGORIE_CONSERVAZIONE,
  erroreRegoleConservazione,
  limiteConservazione,
  schemaConservazione,
  schemaErrore,
  schemaRegolaConservazione,
  TABELLE_CONSERVAZIONE,
  type CategoriaConservazione,
  type Conservazione,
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

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

async function conservazione(tx: Tx, ctx: ContestoRichiesta): Promise<Conservazione> {
  const regole = new Map((await regoleConservazione(tx)).map((r) => [r.categoria, r]));
  const categorie = [];
  for (const categoria of CATEGORIE_CONSERVAZIONE) {
    const r = regole.get(categoria);
    const mesi = r?.mesi ?? null;
    const limite = mesi === null ? null : limiteConservazione(mesi);
    const oltre = [];
    if (limite) {
      for (const tabella of TABELLE_CONSERVAZIONE[categoria]) {
        oltre.push({ tabella, righe: await contaOltreConservazione(tx, tabella, limite) });
      }
    }
    categorie.push({
      categoria,
      mesi,
      aggiornataIl: r ? r.aggiornataIl.toISOString() : null,
      limite: limite ? limite.toISOString() : null,
      oltre,
    });
  }
  return { categorie, puoModificare: ctx.ruolo === 'admin' };
}

export function rotteConservazione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/conservazione',
    {
      schema: {
        tags: ['audit'],
        summary: 'Durate di conservazione per categoria e dati oltre il periodo (solo conteggi)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid() }),
        response: { 200: schemaConservazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'audit', 'lettura');
      return withTenant(db, contestoDb(ctx), (tx) => conservazione(tx, ctx));
    },
  );

  app.put(
    '/conservazione/:categoria',
    {
      schema: {
        tags: ['audit'],
        summary: 'Imposta la durata di una categoria (null = illimitata); solo Amministratore',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), categoria: z.enum(CATEGORIE_CONSERVAZIONE) }),
        body: schemaRegolaConservazione,
        response: { 200: schemaConservazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      if (ctx.ruolo !== 'admin') {
        throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Solo l’Amministratore cambia le durate');
      }
      const categoria: CategoriaConservazione = req.params.categoria;
      const mesi = req.body.mesi;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = new Map((await regoleConservazione(tx)).map((r) => [r.categoria, r.mesi]));
        const regole = Object.fromEntries(
          CATEGORIE_CONSERVAZIONE.map((c) => [c, c === categoria ? mesi : (prima.get(c) ?? null)]),
        );
        if (erroreRegoleConservazione(regole) === 'AUDIT_TROPPO_BREVE') {
          throw new ErroreApi(
            422,
            'AUDIT_TROPPO_BREVE',
            'Il registro delle attività va conservato almeno quanto le altre categorie',
          );
        }
        const riga = await salvaRegolaConservazione(tx, {
          tenantId: ctx.tenantId,
          categoria,
          mesi,
          aggiornataDa: ctx.userId,
        });
        const mesiPrima = prima.get(categoria) ?? null;
        if (mesiPrima !== mesi) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'regola_conservazione',
            entitaId: riga.id,
            sedeId: null,
            prima: { categoria, mesi: mesiPrima },
            dopo: { categoria, mesi },
          });
        }
        return conservazione(tx, ctx);
      });
    },
  );
}
