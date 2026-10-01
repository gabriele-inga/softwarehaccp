/**
 * Dispositivi condivisi e PIN operatore (F-022). Abbinamento e riconoscimento del dispositivo
 * passano dalle funzioni SECURITY DEFINER (nessun contesto aziendale); il resto dentro
 * `withTenant`. Le sessioni (`sessione`, tabella globale di Better Auth) si toccano con `db`.
 */
import { and, desc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { Db, Tx } from './client.js';
import { dispositivo, membership, membershipSede, sessione, utente } from './schema.js';

export type RigaDispositivo = typeof dispositivo.$inferSelect;

export async function creaDispositivo(
  tx: Tx,
  riga: Pick<
    typeof dispositivo.$inferInsert,
    'tenantId' | 'sedeId' | 'nome' | 'codiceHash' | 'codiceScadeIl' | 'creatoDa'
  >,
): Promise<RigaDispositivo> {
  const [r] = await tx.insert(dispositivo).values(riga).returning();
  if (!r) throw new Error('dispositivo non creato');
  return r;
}

export function elencoDispositivi(tx: Tx): Promise<RigaDispositivo[]> {
  return tx.select().from(dispositivo).orderBy(desc(dispositivo.creatoIl));
}

export async function leggiDispositivo(tx: Tx, id: string): Promise<RigaDispositivo | null> {
  const [r] = await tx.select().from(dispositivo).where(eq(dispositivo.id, id));
  return r ?? null;
}

/** Revoca il dispositivo e chiude le sessioni aperte con il PIN su di esso. */
export async function revocaDispositivo(tx: Tx, db: Db, id: string): Promise<boolean> {
  const righe = await tx
    .update(dispositivo)
    .set({ revocatoIl: sql`now()`, codiceHash: null, codiceScadeIl: null, tokenHash: null })
    .where(and(eq(dispositivo.id, id), isNull(dispositivo.revocatoIl)))
    .returning({ id: dispositivo.id });
  if (righe.length === 0) return false;
  await db.delete(sessione).where(eq(sessione.dispositivoId, id));
  return true;
}

export async function abbinaDispositivo(
  db: Db,
  codiceHash: string,
  tokenHash: string,
): Promise<{ id: string; tenantId: string; sedeId: string; nome: string } | null> {
  const [r] = await db.execute<{ id: string; tenant_id: string; sede_id: string; nome: string }>(
    sql`select * from abbina_dispositivo(${codiceHash}, ${tokenHash})`,
  );
  return r ? { id: r.id, tenantId: r.tenant_id, sedeId: r.sede_id, nome: r.nome } : null;
}

export interface DispositivoAttivo {
  id: string;
  tenantId: string;
  sedeId: string;
  nome: string;
  timeoutInattivitaSec: number;
}

export async function dispositivoPerToken(
  db: Db,
  tokenHash: string,
): Promise<DispositivoAttivo | null> {
  const [r] = await db.execute<{
    id: string;
    tenant_id: string;
    sede_id: string;
    nome: string;
    timeout_inattivita_sec: number;
  }>(sql`select * from dispositivo_per_token(${tokenHash})`);
  return r
    ? {
        id: r.id,
        tenantId: r.tenant_id,
        sedeId: r.sede_id,
        nome: r.nome,
        timeoutInattivitaSec: r.timeout_inattivita_sec,
      }
    : null;
}

/** Membership attive con accesso alla sede (tutte le sedi o assegnata), con il loro PIN. */
export function operatoriSede(tx: Tx, sedeId: string) {
  return tx
    .select({
      membershipId: membership.id,
      utenteId: membership.utenteId,
      ruolo: membership.ruolo,
      nome: utente.nome,
      cognome: utente.cognome,
      pinHash: membership.pinHash,
      pinTentativi: membership.pinTentativi,
      pinBloccatoFino: membership.pinBloccatoFino,
    })
    .from(membership)
    .innerJoin(utente, eq(utente.id, membership.utenteId))
    .where(
      and(
        eq(membership.stato, 'attivo'),
        sql`${membership.validoDal} <= now()`,
        or(isNull(membership.validoAl), sql`${membership.validoAl} > now()`),
        eq(utente.stato, 'attivo'),
        or(
          eq(membership.tutteLeSedi, true),
          sql`exists (select 1 from ${membershipSede} ms where ms.membership_id = ${membership.id} and ms.sede_id = ${sedeId})`,
        ),
      ),
    )
    .orderBy(utente.nome);
}

export async function impostaPin(tx: Tx, membershipId: string, pinHash: string | null) {
  await tx
    .update(membership)
    .set({ pinHash, pinTentativi: 0, pinBloccatoFino: null, aggiornatoIl: sql`now()` })
    .where(eq(membership.id, membershipId));
}

/** Esito di un tentativo di PIN: azzera i tentativi o li conta e blocca oltre il massimo. */
export async function esitoPin(
  tx: Tx,
  membershipId: string,
  riuscito: boolean,
  { massimo, bloccoMinuti }: { massimo: number; bloccoMinuti: number },
): Promise<{ bloccato: boolean }> {
  if (riuscito) {
    await tx
      .update(membership)
      .set({ pinTentativi: 0, pinBloccatoFino: null })
      .where(eq(membership.id, membershipId));
    return { bloccato: false };
  }
  const [r] = await tx
    .update(membership)
    .set({
      pinTentativi: sql`${membership.pinTentativi} + 1`,
      pinBloccatoFino: sql`case when ${membership.pinTentativi} + 1 >= ${massimo}
        then now() + make_interval(mins => ${bloccoMinuti}) else ${membership.pinBloccatoFino} end`,
    })
    .where(eq(membership.id, membershipId))
    .returning({ bloccato: isNotNull(membership.pinBloccatoFino) });
  return { bloccato: Boolean(r?.bloccato) };
}

export async function toccaDispositivo(tx: Tx, id: string) {
  await tx
    .update(dispositivo)
    .set({ ultimoAccessoIl: sql`now()` })
    .where(eq(dispositivo.id, id));
}

/** Lega la sessione appena aperta al dispositivo, con scadenza breve. */
export async function sessioneSuDispositivo(
  db: Db,
  token: string,
  dispositivoId: string,
  scadeIl: Date,
) {
  await db
    .update(sessione)
    .set({ dispositivoId, ultimaAttivitaIl: sql`now()`, scadeIl })
    .where(eq(sessione.token, token));
}

export async function leggiSessioneDispositivo(
  db: Db,
  sessioneId: string,
): Promise<{ dispositivoId: string | null; ultimaAttivitaIl: Date | null } | null> {
  const [r] = await db
    .select({ dispositivoId: sessione.dispositivoId, ultimaAttivitaIl: sessione.ultimaAttivitaIl })
    .from(sessione)
    .where(eq(sessione.id, sessioneId));
  return r ?? null;
}

export async function toccaSessione(db: Db, sessioneId: string) {
  await db
    .update(sessione)
    .set({ ultimaAttivitaIl: sql`now()` })
    .where(eq(sessione.id, sessioneId));
}

export async function chiudiSessione(db: Db, sessioneId: string) {
  await db.delete(sessione).where(eq(sessione.id, sessioneId));
}
