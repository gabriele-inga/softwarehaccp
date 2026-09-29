/**
 * Punti della catena di audit da ancorare fuori dal DB (F-123): la testa attuale e l'hash di un
 * progressivo già ancorato. Solo numeri e hash, mai il contenuto delle righe.
 */
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';

export interface PuntoCatena {
  progressivo: number;
  hash: string;
}

const progressivo = z.number().int().min(1);

/** Testa della catena del tenant del contesto (`null` se la catena è vuota). */
export async function testaCatenaAudit(db: Db, ctx: ContestoTenant): Promise<PuntoCatena | null> {
  return withTenant(db, ctx, async (tx) => {
    const [r] = await tx.execute<{ progressivo: string; hash: string }>(
      sql`select progressivo, hash from audit_catena_testa()`,
    );
    return r ? { progressivo: Number(r.progressivo), hash: r.hash } : null;
  });
}

/** Hash della riga `p` della catena del tenant (`null` se non esiste). Richiede tutte le sedi. */
export async function hashCatenaAuditA(
  db: Db,
  ctx: ContestoTenant,
  p: number,
): Promise<string | null> {
  if (ctx.sedi !== '*') throw new Error('hashCatenaAuditA richiede un contesto su tutte le sedi');
  const n = progressivo.parse(p);
  return withTenant(db, ctx, async (tx) => {
    const [r] = await tx.execute<{ hash: string }>(
      sql`select hash from audit_log where progressivo = ${n}`,
    );
    return r?.hash ?? null;
  });
}

/** Testa della catena di piattaforma degli accessi (`null` se vuota). */
export async function testaCatenaAccessi(db: Db): Promise<PuntoCatena | null> {
  const [r] = await db.execute<{ progressivo: string; hash: string }>(
    sql`select progressivo, hash from audit_accessi_testa_attuale()`,
  );
  return r ? { progressivo: Number(r.progressivo), hash: r.hash } : null;
}

/** Hash della riga `p` della catena degli accessi (`null` se non esiste). */
export async function hashCatenaAccessiA(db: Db, p: number): Promise<string | null> {
  const n = progressivo.parse(p);
  const [r] = await db.execute<{ hash: string | null }>(
    sql`select audit_accessi_hash_a(${n}) as hash`,
  );
  return r?.hash ?? null;
}
