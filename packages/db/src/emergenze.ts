/**
 * F-209 (corsia A): tipi di emergenza dell'azienda, emergenze della sede e timeline, dentro
 * `withTenant` (la RLS limita a tenant e sedi in ambito; le query filtrano comunque per sede).
 */
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Tx } from './client.js';
import { emergenza, emergenzaEvento, emergenzaTipo, nonConformita } from './schema.js';

export type RigaTipoEmergenza = typeof emergenzaTipo.$inferSelect;
export type RigaEmergenza = typeof emergenza.$inferSelect;
export type RigaEventoEmergenza = typeof emergenzaEvento.$inferSelect;
export type DatiTipoEmergenzaDb = Pick<
  RigaTipoEmergenza,
  | 'nome'
  | 'descrizione'
  | 'passi'
  | 'contatti'
  | 'gravitaId'
  | 'ruoliAvviso'
  | 'tracciabilita'
  | 'attivo'
>;

export function elencoTipiEmergenza(tx: Tx): Promise<RigaTipoEmergenza[]> {
  return tx.select().from(emergenzaTipo).orderBy(asc(emergenzaTipo.nome)).limit(200);
}

export async function leggiTipoEmergenza(tx: Tx, id: string): Promise<RigaTipoEmergenza | null> {
  const [r] = await tx.select().from(emergenzaTipo).where(eq(emergenzaTipo.id, id));
  return r ?? null;
}

export async function creaTipoEmergenza(
  tx: Tx,
  d: DatiTipoEmergenzaDb & { tenantId: string },
): Promise<RigaTipoEmergenza> {
  const [r] = await tx.insert(emergenzaTipo).values(d).returning();
  if (!r) throw new Error('tipo di emergenza non creato');
  return r;
}

export async function modificaTipoEmergenza(
  tx: Tx,
  id: string,
  d: DatiTipoEmergenzaDb,
): Promise<RigaTipoEmergenza | null> {
  const [r] = await tx
    .update(emergenzaTipo)
    .set({ ...d, aggiornatoIl: new Date() })
    .where(eq(emergenzaTipo.id, id))
    .returning();
  return r ?? null;
}

const colonneEmergenza = { e: emergenza, ncCodice: nonConformita.codice };

export function elencoEmergenze(tx: Tx, sedeId: string) {
  return tx
    .select(colonneEmergenza)
    .from(emergenza)
    .leftJoin(nonConformita, eq(nonConformita.id, emergenza.ncId))
    .where(eq(emergenza.sedeId, sedeId))
    .orderBy(desc(emergenza.attivataIl))
    .limit(500);
}

export async function leggiEmergenza(tx: Tx, sedeId: string, id: string) {
  const [r] = await tx
    .select(colonneEmergenza)
    .from(emergenza)
    .leftJoin(nonConformita, eq(nonConformita.id, emergenza.ncId))
    .where(and(eq(emergenza.sedeId, sedeId), eq(emergenza.id, id)));
  return r ?? null;
}

export async function creaEmergenza(
  tx: Tx,
  d: Pick<
    RigaEmergenza,
    | 'tenantId'
    | 'sedeId'
    | 'tipoId'
    | 'nomeTipo'
    | 'passi'
    | 'contatti'
    | 'tracciabilita'
    | 'motivo'
    | 'attivataDa'
  >,
): Promise<RigaEmergenza> {
  const [r] = await tx.insert(emergenza).values(d).returning();
  if (!r) throw new Error('emergenza non creata');
  return r;
}

export async function collegaNcEmergenza(tx: Tx, id: string, ncId: string): Promise<void> {
  await tx.update(emergenza).set({ ncId }).where(eq(emergenza.id, id));
}

/** Chiude un'emergenza attiva; `null` se era già chiusa (o non è della sede). */
export async function chiudiEmergenza(
  tx: Tx,
  sedeId: string,
  id: string,
  d: { chiusaDa: string; esito: string },
): Promise<RigaEmergenza | null> {
  const [r] = await tx
    .update(emergenza)
    .set({ chiusaDa: d.chiusaDa, esito: d.esito, chiusaIl: new Date() })
    .where(and(eq(emergenza.sedeId, sedeId), eq(emergenza.id, id), isNull(emergenza.chiusaIl)))
    .returning();
  return r ?? null;
}

export async function aggiungiEventoEmergenza(
  tx: Tx,
  d: Pick<
    RigaEventoEmergenza,
    'tenantId' | 'sedeId' | 'emergenzaId' | 'utenteId' | 'tipo' | 'passo' | 'testo' | 'fileId'
  >,
): Promise<RigaEventoEmergenza> {
  const [r] = await tx.insert(emergenzaEvento).values(d).returning();
  if (!r) throw new Error('evento non creato');
  return r;
}

export function eventiEmergenze(tx: Tx, ids: readonly string[]): Promise<RigaEventoEmergenza[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return tx
    .select()
    .from(emergenzaEvento)
    .where(inArray(emergenzaEvento.emergenzaId, [...ids]))
    .orderBy(asc(emergenzaEvento.il), asc(emergenzaEvento.id));
}
