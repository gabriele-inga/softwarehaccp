/**
 * 2FA TOTP (F-011): accesso ai dati. La crittografia (cifratura del segreto, hash dei codici,
 * calcolo dei codici TOTP) sta nell'api; qui solo letture e scritture atomiche.
 * `due_fattori` passa dalla RLS con `withUtente`; le sfide del login in due fasi stanno in
 * `verifica_auth` (tabella di Better Auth, già ripulita dalle scadute da `eliminaAuthScadute`).
 */
import { and, eq, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './client.js';
import { withUtente } from './contesto.js';
import { dueFattori, sessione, utente, verificaAuth } from './schema.js';

export interface DueFattori {
  segretoCifrato: string;
  /** `null` = attivazione avviata e non ancora confermata con un codice. */
  attivataIl: Date | null;
  codiciBackupRimasti: number;
}

export function leggiDueFattori(db: Db, utenteId: string): Promise<DueFattori | null> {
  return withUtente(db, utenteId, async (tx) => {
    const [r] = await tx
      .select({
        segretoCifrato: dueFattori.segretoCifrato,
        attivataIl: dueFattori.attivataIl,
        codiciBackupRimasti: sql<number>`cardinality(${dueFattori.codiciBackupHash})::int`,
      })
      .from(dueFattori)
      .where(eq(dueFattori.utenteId, utenteId));
    return r ?? null;
  });
}

/**
 * Avvia (o riavvia) l'attivazione con un nuovo segreto. `false` se la 2FA è già attiva: non si
 * sostituisce un segreto in uso senza prima disattivarla.
 */
export function avviaDueFattori(
  db: Db,
  utenteId: string,
  segretoCifrato: string,
): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const righe = await tx
      .insert(dueFattori)
      .values({ utenteId, segretoCifrato })
      .onConflictDoUpdate({
        target: dueFattori.utenteId,
        set: { segretoCifrato, codiciBackupHash: [], ultimoPasso: null, aggiornatoIl: sql`now()` },
        setWhere: isNull(dueFattori.attivataIl),
      })
      .returning({ utenteId: dueFattori.utenteId });
    return righe.length === 1;
  });
}

/** Conferma l'attivazione (primo codice valido): salva gli hash dei codici di backup. */
export function confermaDueFattori(
  db: Db,
  utenteId: string,
  passo: number,
  codiciBackupHash: string[],
): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const righe = await tx
      .update(dueFattori)
      .set({
        attivataIl: sql`now()`,
        ultimoPasso: passo,
        codiciBackupHash,
        aggiornatoIl: sql`now()`,
      })
      .where(and(eq(dueFattori.utenteId, utenteId), isNull(dueFattori.attivataIl)))
      .returning({ utenteId: dueFattori.utenteId });
    return righe.length === 1;
  });
}

/**
 * Accetta l'intervallo TOTP `passo` solo se successivo all'ultimo usato (niente riuso dello
 * stesso codice, anche con due richieste concorrenti).
 */
export function registraPassoTotp(db: Db, utenteId: string, passo: number): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const righe = await tx
      .update(dueFattori)
      .set({ ultimoPasso: passo, aggiornatoIl: sql`now()` })
      .where(
        and(
          eq(dueFattori.utenteId, utenteId),
          or(isNull(dueFattori.ultimoPasso), lt(dueFattori.ultimoPasso, passo)),
        ),
      )
      .returning({ utenteId: dueFattori.utenteId });
    return righe.length === 1;
  });
}

/** Consuma un codice di backup (per hash): `false` se non esiste o è già stato usato. */
export function usaCodiceBackup(db: Db, utenteId: string, hash: string): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const righe = await tx
      .update(dueFattori)
      .set({
        codiciBackupHash: sql`array_remove(${dueFattori.codiciBackupHash}, ${hash})`,
        aggiornatoIl: sql`now()`,
      })
      .where(
        and(eq(dueFattori.utenteId, utenteId), sql`${hash} = any(${dueFattori.codiciBackupHash})`),
      )
      .returning({ utenteId: dueFattori.utenteId });
    return righe.length === 1;
  });
}

/** F-130: sostituisce i codici di backup (i precedenti smettono di valere); solo con 2FA attiva. */
export function sostituisciCodiciBackup(
  db: Db,
  utenteId: string,
  codiciBackupHash: string[],
): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const righe = await tx
      .update(dueFattori)
      .set({ codiciBackupHash, aggiornatoIl: sql`now()` })
      .where(and(eq(dueFattori.utenteId, utenteId), isNotNull(dueFattori.attivataIl)))
      .returning({ utenteId: dueFattori.utenteId });
    return righe.length === 1;
  });
}

/**
 * F-130: reset assistito (operatore della piattaforma): la 2FA dell'utente torna "da attivare"
 * e tutte le sue sessioni si chiudono. `null` se l'email non corrisponde a nessun utente.
 */
export async function resetDueFattori(
  db: Db,
  email: string,
): Promise<{ utenteId: string; sessioniChiuse: number } | null> {
  const [u] = await db.select({ id: utente.id }).from(utente).where(eq(utente.email, email));
  if (!u) return null;
  await eliminaDueFattori(db, u.id);
  const chiuse = await db
    .delete(sessione)
    .where(eq(sessione.utenteId, u.id))
    .returning({ id: sessione.id });
  return { utenteId: u.id, sessioniChiuse: chiuse.length };
}

export function eliminaDueFattori(db: Db, utenteId: string): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const righe = await tx
      .delete(dueFattori)
      .where(eq(dueFattori.utenteId, utenteId))
      .returning({ utenteId: dueFattori.utenteId });
    return righe.length === 1;
  });
}

/* Sfide del login in due fasi: password corretta, sessione non ancora creata. */

const PREFISSO_SFIDA = 'due-fattori:';
const schemaSfida = z.object({ utenteId: z.uuid(), tentativi: z.number().int().min(0) });
export type SfidaDueFattori = z.infer<typeof schemaSfida>;

/** Salva la sfida con l'hash del token del cookie (mai il token in chiaro). */
export async function creaSfidaDueFattori(
  db: Db,
  hashToken: string,
  utenteId: string,
  scadeIl: Date,
): Promise<void> {
  await db.insert(verificaAuth).values({
    identificatore: PREFISSO_SFIDA + hashToken,
    valore: JSON.stringify({ utenteId, tentativi: 0 }),
    scadeIl,
  });
}

/** Sfida valida e non scaduta, o `null`. */
export async function leggiSfidaDueFattori(
  db: Db,
  hashToken: string,
): Promise<(SfidaDueFattori & { valore: string }) | null> {
  const [r] = await db
    .select({ valore: verificaAuth.valore })
    .from(verificaAuth)
    .where(
      and(
        eq(verificaAuth.identificatore, PREFISSO_SFIDA + hashToken),
        gt(verificaAuth.scadeIl, sql`now()`),
      ),
    );
  if (!r) return null;
  const letto = schemaSfida.safeParse(JSON.parse(r.valore));
  return letto.success ? { ...letto.data, valore: r.valore } : null;
}

/**
 * Conta un codice errato; oltre `massimo` la sfida viene eliminata. Aggiornamento condizionato
 * al valore letto: due tentativi concorrenti non contano come uno.
 */
export async function tentativoFallitoSfida(
  db: Db,
  hashToken: string,
  letta: SfidaDueFattori & { valore: string },
  massimo: number,
): Promise<void> {
  const identificatore = PREFISSO_SFIDA + hashToken;
  const tentativi = letta.tentativi + 1;
  if (tentativi >= massimo) {
    await eliminaSfidaDueFattori(db, hashToken);
    return;
  }
  const righe = await db
    .update(verificaAuth)
    .set({
      valore: JSON.stringify({ utenteId: letta.utenteId, tentativi }),
      aggiornatoIl: sql`now()`,
    })
    .where(
      and(eq(verificaAuth.identificatore, identificatore), eq(verificaAuth.valore, letta.valore)),
    )
    .returning({ id: verificaAuth.id });
  // Aggiornata nel frattempo da un'altra richiesta: nel dubbio la sfida non vale più.
  if (righe.length === 0) await eliminaSfidaDueFattori(db, hashToken);
}

/** Elimina la sfida; `true` se c'era (serve a usarla una sola volta). */
export async function eliminaSfidaDueFattori(db: Db, hashToken: string): Promise<boolean> {
  const righe = await db
    .delete(verificaAuth)
    .where(eq(verificaAuth.identificatore, PREFISSO_SFIDA + hashToken))
    .returning({ id: verificaAuth.id });
  return righe.length > 0;
}
