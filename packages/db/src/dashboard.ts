/**
 * Cruscotto (F-072, docs/07 W-03): conteggi di una sede in un periodo, dentro `withTenant`
 * (RLS tenant + sede). Solo i controlli configurati: nessun giudizio di conformità.
 */
import { and, eq, gte, inArray, lt, lte, notInArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { versioneCorrente } from './registrazioni.js';
import {
  controlloAtteso,
  gravitaNc,
  nonConformita,
  puntoControllo,
  registrazione,
} from './schema.js';

export interface DatiDashboard {
  attesi: number;
  eseguiti: number;
  mancati: number;
  inFinestra: number;
  tardivi: number;
  fuoriLimite: number;
  ncAperte: { gravitaId: string | null; nome: string | null; colore: string | null; n: number }[];
  puntiIncompleti: number;
}

/** Periodo [da, adesso]: controlli con la finestra già iniziata; registrazioni eseguite nel periodo. */
export async function datiDashboard(
  tx: Tx,
  sedeId: string,
  da: Date,
  adesso: Date,
): Promise<DatiDashboard> {
  const controlli = await tx
    .select({
      eseguiti: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito')::int`,
      mancati: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'mancato' or (${controlloAtteso.stato} = 'atteso' and ${controlloAtteso.finestraFine} <= ${adesso.toISOString()}::timestamptz))::int`,
      attesi: sql<number>`count(*)::int`,
      inFinestra: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito' and ${registrazione.eseguitaIl} < ${controlloAtteso.finestraFine} and not ${registrazione.tardiva})::int`,
      tardivi: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito' and (${registrazione.eseguitaIl} >= ${controlloAtteso.finestraFine} or ${registrazione.tardiva}))::int`,
    })
    .from(controlloAtteso)
    .leftJoin(registrazione, eq(registrazione.id, controlloAtteso.registrazioneId))
    .where(
      and(
        eq(controlloAtteso.sedeId, sedeId),
        gte(controlloAtteso.finestraInizio, da),
        lte(controlloAtteso.finestraInizio, adesso),
        inArray(controlloAtteso.stato, ['atteso', 'eseguito', 'mancato']),
      ),
    );
  const [fuori] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(registrazione)
    .where(
      and(
        eq(registrazione.sedeId, sedeId),
        eq(registrazione.esito, 'non_conforme'),
        gte(registrazione.eseguitaIl, da),
        lt(registrazione.eseguitaIl, adesso),
        versioneCorrente,
      ),
    );
  const nc = await tx
    .select({
      gravitaId: nonConformita.gravitaId,
      nome: gravitaNc.nome,
      colore: gravitaNc.colore,
      ordine: gravitaNc.ordine,
      n: sql<number>`count(*)::int`,
    })
    .from(nonConformita)
    .leftJoin(gravitaNc, eq(gravitaNc.id, nonConformita.gravitaId))
    .where(
      and(
        eq(nonConformita.sedeId, sedeId),
        notInArray(nonConformita.stato, ['chiusa', 'annullata']),
      ),
    )
    .groupBy(nonConformita.gravitaId, gravitaNc.nome, gravitaNc.colore, gravitaNc.ordine)
    .orderBy(sql`${gravitaNc.ordine} nulls last`);
  const [incompleti] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(puntoControllo)
    .where(
      and(
        eq(puntoControllo.sedeId, sedeId),
        eq(puntoControllo.attivo, true),
        eq(puntoControllo.configurato, false),
      ),
    );
  const c = controlli[0];
  return {
    attesi: c?.attesi ?? 0,
    eseguiti: c?.eseguiti ?? 0,
    mancati: c?.mancati ?? 0,
    inFinestra: c?.inFinestra ?? 0,
    tardivi: c?.tardivi ?? 0,
    fuoriLimite: fuori?.n ?? 0,
    ncAperte: nc.map((r) => ({ gravitaId: r.gravitaId, nome: r.nome, colore: r.colore, n: r.n })),
    puntiIncompleti: incompleti?.n ?? 0,
  };
}
