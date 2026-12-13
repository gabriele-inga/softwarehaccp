/**
 * Conservazione dei dati (F-106, docs/06 "Conservazione dei dati"). Durata per categoria decisa
 * dall'azienda (nessun default: vuoto = illimitata) e report di quanti dati sono oltre il
 * periodo. **Non cancella nulla.** Solo chi ha la capacità `export_completo` (Amministratore):
 * è la stessa persona che può scaricare tutti i dati dell'azienda (F-080). Ogni modifica
 * nell'audit log con le durate prima/dopo.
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
  categoriePiuLungheDellAudit,
  dataLocale,
  haCapacita,
  limiteConservazione,
  schemaConservazione,
  schemaErrore,
  schemaModificaConservazione,
  schemaParametriTenant,
  type CategoriaConservazione,
  type Conservazione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, type ContestoRichiesta } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 422: schemaErrore };

function richiediAmministratore(ctx: ContestoRichiesta): void {
  if (!haCapacita(ctx, 'export_completo'))
    throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');
}

async function vista(tx: Tx, adesso: Date): Promise<Conservazione> {
  const oggi = dataLocale(adesso);
  const regole = new Map((await regoleConservazione(tx)).map((r) => [r.categoria, r]));
  const voci = [];
  for (const categoria of CATEGORIE_CONSERVAZIONE) {
    const r = regole.get(categoria);
    const mesi = r?.mesi ?? null;
    const limite = mesi === null ? null : limiteConservazione(oggi, mesi);
    const conteggio = await contaOltreConservazione(tx, categoria, limite);
    voci.push({
      categoria,
      mesi,
      aggiornatoIl: r ? r.aggiornatoIl.toISOString() : null,
      limite,
      ...conteggio,
    });
  }
  return { voci, calcolatoIl: oggi };
}

export function rotteConservazione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/conservazione',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Durate di conservazione per categoria e dati oltre il periodo',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaConservazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediAmministratore(ctx);
      return withTenant(db, contestoDb(ctx), (tx) => vista(tx, new Date()));
    },
  );

  app.put(
    '/conservazione',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Salva le durate di conservazione (vuoto = illimitata; nessuna cancellazione)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModificaConservazione,
        response: { 200: schemaConservazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediAmministratore(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuali = new Map(
          (await regoleConservazione(tx)).map((r) => [r.categoria, r.mesi] as const),
        );
        const dopo = new Map(attuali);
        for (const r of req.body.regole) dopo.set(r.categoria, r.mesi);
        const complete = CATEGORIE_CONSERVAZIONE.map((categoria) => ({
          categoria,
          mesi: dopo.get(categoria) ?? null,
        }));
        const piuLunghe = categoriePiuLungheDellAudit(complete);
        if (piuLunghe.length > 0)
          throw new ErroreApi(
            422,
            'CONSERVAZIONE_AUDIT_CORTA',
            'Il registro delle attività non può essere conservato meno dei dati che documenta',
            { categorie: piuLunghe },
          );
        const prima: Partial<Record<CategoriaConservazione, number | null>> = {};
        const nuove: Partial<Record<CategoriaConservazione, number | null>> = {};
        for (const r of req.body.regole) {
          const vecchia = attuali.get(r.categoria) ?? null;
          if (vecchia === r.mesi) continue;
          await salvaRegolaConservazione(tx, {
            tenantId: ctx.tenantId,
            utenteId: ctx.userId,
            categoria: r.categoria,
            mesi: r.mesi,
          });
          prima[r.categoria] = vecchia;
          nuove[r.categoria] = r.mesi;
        }
        if (Object.keys(nuove).length > 0)
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'conservazione_dati',
            entitaId: ctx.tenantId,
            prima,
            dopo: nuove,
          });
        return vista(tx, new Date());
      });
    },
  );
}
