import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './client.js';

export interface EsitoPuliziaAuth {
  sessioni: number;
  verifiche: number;
}

/**
 * Elimina sessioni e token di verifica scaduti da più di `giorni` giorni (retention docs/10).
 * Tabelle globali senza RLS; il confronto usa l'orologio del DB. Sessioni ancora valide e
 * scadute da meno di `giorni` restano intatte.
 */
export async function eliminaAuthScadute(db: Db, giorni: number): Promise<EsitoPuliziaAuth> {
  const g = z.number().int().min(1).parse(giorni);
  return db.transaction(async (tx) => {
    const soglia = sql`now() - make_interval(days => ${g}::int)`;
    const sessioni = await tx.execute(sql`delete from sessione where scade_il < ${soglia}`);
    const verifiche = await tx.execute(sql`delete from verifica_auth where scade_il < ${soglia}`);
    return { sessioni: sessioni.count, verifiche: verifiche.count };
  });
}
