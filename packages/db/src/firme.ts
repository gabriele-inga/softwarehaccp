/** Firme elettroniche semplici (F-035): query dentro `withTenant`; tabella append-only. */
import { and, asc, eq } from 'drizzle-orm';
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
