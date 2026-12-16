/** Firme elettroniche semplici (F-035): query dentro `withTenant`; tabella append-only. */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import { accountAuth, firma } from './schema.js';

export type RigaFirma = typeof firma.$inferSelect;

export async function inserisciFirma(
  tx: Tx,
  riga: Omit<typeof firma.$inferInsert, 'id' | 'firmataIl'>,
): Promise<RigaFirma> {
  const [r] = await tx.insert(firma).values(riga).returning();
  if (!r) throw new Error('firma non inserita');
  return r;
}

/** Finestra entro cui due firme identiche sono lo stesso gesto ripetuto (doppio clic, rete lenta). */
const SECONDI_STESSA_FIRMA = 30;

/**
 * F-272: la firma identica appena apposta (stessa persona, oggetto, azione, metodo e contenuto), se
 * c'è. Il blocco fino a fine transazione mette in fila le richieste partite insieme: la seconda
 * vede la firma della prima. Più avanti la stessa persona può firmare di nuovo.
 */
export async function firmaAppenaApposta(
  tx: Tx,
  d: Pick<
    typeof firma.$inferInsert,
    'utenteId' | 'entitaTipo' | 'entitaId' | 'azione' | 'metodo' | 'hashContenuto'
  >,
): Promise<RigaFirma | null> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended('firma:' || ${d.utenteId}::text || ':' || ${d.entitaId}::text, 0))`,
  );
  const [r] = await tx
    .select()
    .from(firma)
    .where(
      and(
        eq(firma.utenteId, d.utenteId),
        eq(firma.entitaTipo, d.entitaTipo),
        eq(firma.entitaId, d.entitaId),
        eq(firma.azione, d.azione),
        eq(firma.metodo, d.metodo),
        eq(firma.hashContenuto, d.hashContenuto),
        sql`${firma.firmataIl} > clock_timestamp() - make_interval(secs => ${SECONDI_STESSA_FIRMA})`,
      ),
    )
    .orderBy(desc(firma.firmataIl))
    .limit(1);
  return r ?? null;
}

export async function leggiFirma(tx: Tx, id: string): Promise<RigaFirma | null> {
  const [r] = await tx.select().from(firma).where(eq(firma.id, id));
  return r ?? null;
}

export function firmeDiEntita(tx: Tx, entitaTipo: string, entitaId: string) {
  return tx
    .select()
    .from(firma)
    .where(and(eq(firma.entitaTipo, entitaTipo), eq(firma.entitaId, entitaId)))
    .orderBy(asc(firma.firmataIl));
}

/** Hash della password dell'utente (per la ri-autenticazione prima di firmare). */
export async function hashPasswordUtente(db: Db, utenteId: string): Promise<string | null> {
  const [r] = await db
    .select({ hash: accountAuth.passwordHash })
    .from(accountAuth)
    .where(and(eq(accountAuth.utenteId, utenteId), eq(accountAuth.provider, 'credential')));
  return r?.hash ?? null;
}
