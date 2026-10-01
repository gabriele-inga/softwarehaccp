/** Addetti e Responsabili HACCP (F-019): query dentro `withTenant` (RLS del tenant). */
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import { addetto, addettoSede, responsabileHaccp } from './schema.js';

export type RigaAddetto = typeof addetto.$inferSelect & { sedi: string[] };
export type DatiAddettoDb = Omit<
  typeof addetto.$inferInsert,
  'id' | 'tenantId' | 'creatoIl' | 'aggiornatoIl'
>;

async function conSedi(tx: Tx, righe: (typeof addetto.$inferSelect)[]): Promise<RigaAddetto[]> {
  if (righe.length === 0) return [];
  const sedi = await tx
    .select()
    .from(addettoSede)
    .where(
      inArray(
        addettoSede.addettoId,
        righe.map((r) => r.id),
      ),
    );
  return righe.map((r) => ({
    ...r,
    sedi: sedi.filter((s) => s.addettoId === r.id).map((s) => s.sedeId),
  }));
}

export async function elencoAddetti(
  tx: Tx,
  f: { q?: string | undefined; soloAttivi?: boolean | undefined },
): Promise<RigaAddetto[]> {
  const testo = f.q ? `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
  const cond: (SQL | undefined)[] = [
    f.soloAttivi ? eq(addetto.attivo, true) : undefined,
    testo ? or(ilike(addetto.nome, testo), ilike(addetto.cognome, testo)) : undefined,
  ];
  const righe = await tx
    .select()
    .from(addetto)
    .where(and(...cond))
    .orderBy(asc(addetto.cognome), asc(addetto.nome))
    .limit(1000);
  return conSedi(tx, righe);
}

export async function leggiAddetto(tx: Tx, id: string): Promise<RigaAddetto | null> {
  const righe = await tx.select().from(addetto).where(eq(addetto.id, id));
  return (await conSedi(tx, righe))[0] ?? null;
}

/** L'addetto collegato all'utente, se c'è. */
export async function addettoDiUtente(tx: Tx, utenteId: string): Promise<RigaAddetto | null> {
  const righe = await tx.select().from(addetto).where(eq(addetto.utenteId, utenteId));
  return (await conSedi(tx, righe))[0] ?? null;
}

export async function salvaAddetto(
  tx: Tx,
  tenantId: string,
  id: string | null,
  dati: Partial<DatiAddettoDb>,
  sedi: readonly string[] | undefined,
): Promise<RigaAddetto | null> {
  let riga: typeof addetto.$inferSelect | undefined;
  if (id) {
    [riga] = await tx
      .update(addetto)
      .set({ ...dati, aggiornatoIl: sql`now()` })
      .where(eq(addetto.id, id))
      .returning();
  } else {
    [riga] = await tx
      .insert(addetto)
      .values({ nome: '', cognome: '', ...dati, tenantId })
      .returning();
  }
  if (!riga) return null;
  if (sedi) {
    await tx.delete(addettoSede).where(eq(addettoSede.addettoId, riga.id));
    if (sedi.length > 0) {
      await tx
        .insert(addettoSede)
        .values(sedi.map((sedeId) => ({ tenantId, addettoId: riga.id, sedeId })));
    }
  }
  return leggiAddetto(tx, riga.id);
}

export type RigaResponsabile = typeof responsabileHaccp.$inferSelect;

/** Storico dei Responsabili HACCP visibili (aziendali e delle sedi nell'ambito), recenti prima. */
export function storicoResponsabili(tx: Tx): Promise<RigaResponsabile[]> {
  return tx
    .select()
    .from(responsabileHaccp)
    .orderBy(desc(responsabileHaccp.dal), desc(responsabileHaccp.creatoIl));
}

/**
 * Nuovo Responsabile HACCP dell'ambito (sede o aziendale) dal giorno `dal`: chiude quello in
 * carica al giorno prima. `null` se quello in carica è iniziato lo stesso giorno o dopo.
 */
export async function nominaResponsabile(
  tx: Tx,
  r: { tenantId: string; sedeId: string | null; addettoId: string; dal: string },
): Promise<{ nuovo: RigaResponsabile; chiuso: RigaResponsabile | null } | null> {
  const ambito = r.sedeId
    ? eq(responsabileHaccp.sedeId, r.sedeId)
    : isNull(responsabileHaccp.sedeId);
  const [inCarica] = await tx
    .select()
    .from(responsabileHaccp)
    .where(and(ambito, isNull(responsabileHaccp.al)))
    .for('update');
  if (inCarica && inCarica.dal >= r.dal) return null;
  let chiuso: RigaResponsabile | null = null;
  if (inCarica) {
    [chiuso = null] = await tx
      .update(responsabileHaccp)
      .set({ al: sql`(${r.dal}::date - 1)` })
      .where(eq(responsabileHaccp.id, inCarica.id))
      .returning();
  }
  const [nuovo] = await tx
    .insert(responsabileHaccp)
    .values({ tenantId: r.tenantId, sedeId: r.sedeId, addettoId: r.addettoId, dal: r.dal })
    .returning();
  if (!nuovo) throw new Error('responsabile non inserito');
  return { nuovo, chiuso };
}
