/** Non conformità (F-051/F-052): query da usare dentro `withTenant` (RLS: tenant + sede). */
import { and, asc, desc, eq, gte, inArray, lt, notInArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { membership, ncContatore, ncEvento, nonConformita } from './schema.js';

export type RigaNc = typeof nonConformita.$inferSelect;
export type NuovaRigaNc = Omit<typeof nonConformita.$inferInsert, 'codice'>;
export type RigaEventoNc = typeof ncEvento.$inferSelect;

/**
 * Prossimo numero progressivo dell'anno per il tenant: l'upsert blocca la riga del contatore
 * fino alla fine della transazione, così due NC concorrenti non prendono lo stesso numero.
 */
export async function prossimoNumeroNc(tx: Tx, tenantId: string, anno: number): Promise<number> {
  const [r] = await tx
    .insert(ncContatore)
    .values({ tenantId, anno, ultimo: 1 })
    .onConflictDoUpdate({
      target: [ncContatore.tenantId, ncContatore.anno],
      set: { ultimo: sql`${ncContatore.ultimo} + 1` },
    })
    .returning({ ultimo: ncContatore.ultimo });
  if (!r) throw new Error('contatore NC non aggiornato');
  return r.ultimo;
}

/** Inserisce la NC; `null` se la registrazione ha già la sua NC (vincolo unico, F-052). */
export async function inserisciNc(
  tx: Tx,
  riga: NuovaRigaNc & { codice: string },
): Promise<RigaNc | null> {
  const [r] = await tx.insert(nonConformita).values(riga).onConflictDoNothing().returning();
  return r ?? null;
}

export async function leggiNc(tx: Tx, id: string): Promise<RigaNc | null> {
  const [r] = await tx.select().from(nonConformita).where(eq(nonConformita.id, id));
  return r ?? null;
}

export async function ncDiRegistrazione(tx: Tx, registrazioneId: string): Promise<RigaNc | null> {
  const [r] = await tx
    .select()
    .from(nonConformita)
    .where(eq(nonConformita.registrazioneId, registrazioneId));
  return r ?? null;
}

/** NC della sede, dalla più recente; `attive` = non chiuse né annullate (F-054: più filtri). */
export function elencoNc(
  tx: Tx,
  sedeId: string,
  f: {
    stato?: string | undefined;
    gravitaId?: string | undefined;
    da?: Date;
    a?: Date;
    /** F-079: l'export ne legge di più dell'elenco a video. */
    limite?: number;
  } = {},
): Promise<RigaNc[]> {
  return tx
    .select()
    .from(nonConformita)
    .where(
      and(
        eq(nonConformita.sedeId, sedeId),
        f.stato === 'attive'
          ? notInArray(nonConformita.stato, ['chiusa', 'annullata'])
          : f.stato
            ? eq(nonConformita.stato, f.stato)
            : undefined,
        f.gravitaId ? eq(nonConformita.gravitaId, f.gravitaId) : undefined,
        f.da ? gte(nonConformita.rilevataIl, f.da) : undefined,
        f.a ? lt(nonConformita.rilevataIl, f.a) : undefined,
      ),
    )
    .orderBy(desc(nonConformita.rilevataIl), desc(nonConformita.codice))
    .limit(f.limite ?? 200);
}

export async function modificaNc(
  tx: Tx,
  id: string,
  campi: Partial<Omit<RigaNc, 'id' | 'tenantId' | 'sedeId' | 'codice' | 'creatoIl'>>,
): Promise<RigaNc | null> {
  const [r] = await tx
    .update(nonConformita)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(nonConformita.id, id))
    .returning();
  return r ?? null;
}

export async function aggiungiEventoNc(
  tx: Tx,
  e: {
    tenantId: string;
    sedeId: string;
    ncId: string;
    tipo: string;
    dati?: Record<string, unknown>;
    utenteId: string | null;
  },
): Promise<void> {
  await tx.insert(ncEvento).values({ ...e, dati: e.dati ?? {} });
}

export function eventiNc(tx: Tx, ncId: string): Promise<RigaEventoNc[]> {
  return tx.select().from(ncEvento).where(eq(ncEvento.ncId, ncId)).orderBy(asc(ncEvento.id));
}

/** Membri attivi del tenant tra `utenti` (per assegnare il responsabile della NC). */
export async function membriAttivi(
  tx: Tx,
  tenantId: string,
  utenti: readonly string[],
): Promise<Set<string>> {
  if (utenti.length === 0) return new Set();
  const righe = await tx
    .select({ utenteId: membership.utenteId })
    .from(membership)
    .where(
      and(
        eq(membership.tenantId, tenantId),
        eq(membership.stato, 'attivo'),
        inArray(membership.utenteId, [...utenti]),
      ),
    );
  return new Set(righe.map((r) => r.utenteId));
}
