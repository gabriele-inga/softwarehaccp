/**
 * Dati di etichetta dei prodotti (F-304, corsia B), dentro `withTenant`: dato aziendale, la RLS
 * limita al tenant. Una riga per ricetta (upsert), mai cancellata: la storia sta nell'audit.
 */
import { eq, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import { etichettaProdotto } from './schema.js';

export type RigaEtichettaProdotto = typeof etichettaProdotto.$inferSelect;
export type CampiEtichettaProdotto = Omit<
  typeof etichettaProdotto.$inferInsert,
  'id' | 'tenantId' | 'ricettaId' | 'creatoIl' | 'aggiornatoIl' | 'tokenPubblico' | 'pubblicataIl'
>;

export async function leggiEtichettaProdotto(
  tx: Tx,
  ricettaId: string,
): Promise<RigaEtichettaProdotto | null> {
  const [r] = await tx
    .select()
    .from(etichettaProdotto)
    .where(eq(etichettaProdotto.ricettaId, ricettaId));
  return r ?? null;
}

export async function salvaEtichettaProdotto(
  tx: Tx,
  tenantId: string,
  ricettaId: string,
  campi: CampiEtichettaProdotto,
): Promise<RigaEtichettaProdotto> {
  const [r] = await tx
    .insert(etichettaProdotto)
    .values({ tenantId, ricettaId, ...campi })
    .onConflictDoUpdate({
      target: [etichettaProdotto.tenantId, etichettaProdotto.ricettaId],
      set: { ...campi, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('etichetta non salvata');
  return r;
}

/**
 * F-309: attiva (o rigenera) la pagina pubblica con un nuovo token casuale, oppure la disattiva
 * (`attiva = false`, token cancellato: il vecchio link non risponde più). `null` se l'etichetta
 * non è ancora salvata.
 */
export async function impostaEtichettaPubblica(
  tx: Tx,
  ricettaId: string,
  attiva: boolean,
): Promise<RigaEtichettaProdotto | null> {
  const [r] = await tx
    .update(etichettaProdotto)
    .set(
      attiva
        ? {
            tokenPubblico: sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`,
            pubblicataIl: sql`now()`,
          }
        : { tokenPubblico: null, pubblicataIl: null },
    )
    .where(eq(etichettaProdotto.ricettaId, ricettaId))
    .returning();
  return r ?? null;
}

/** F-309: tenant e ricetta della pagina pubblica attiva con quel token (senza contesto). */
export async function etichettaPerToken(
  db: Db,
  token: string,
): Promise<{ tenantId: string; ricettaId: string } | null> {
  const [r] = await db.execute<{ tenant_id: string; ricetta_id: string }>(
    sql`select * from etichetta_per_token(${token})`,
  );
  return r ? { tenantId: r.tenant_id, ricettaId: r.ricetta_id } : null;
}
