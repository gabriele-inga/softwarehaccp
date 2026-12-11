/**
 * Verifica in due passaggi con codice via email (F-236): obbligo per ruolo, sfide del login in due
 * fasi e blocco per troppi codici errati. Il codice e il suo hash li calcola l'api: qui solo
 * letture e scritture atomiche.
 *
 * Sfide e contatori stanno in `verifica_auth` (tabella di Better Auth senza tenant né RLS, già
 * ripulita dalle righe scadute da `eliminaAuthScadute`):
 * - `codice-email:<hash del token del cookie>` ⇒ sfida (utente, hash del codice, scadenze, tentativi);
 * - `codice-email-falliti:<utente>` ⇒ codici errati dell'account nella finestra corrente.
 */
import { and, eq, gt, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from './client.js';
import { withUtente } from './contesto.js';
import { membership, tenant, utente, verificaAuth } from './schema.js';

/**
 * L'accesso dell'utente richiede il codice via email se in almeno un'azienda (non disdetta) ha
 * una membership attiva ora con un ruolo scelto dall'Amministratore di quell'azienda: vale la
 * regola più severa tra le sue aziende. `withUtente`: le policy `membership_propria` e
 * `tenant_membro` mostrano solo le sue membership e le sue aziende.
 */
export function verificaEmailRichiesta(db: Db, utenteId: string): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const [r] = await tx
      .select({ id: membership.id })
      .from(membership)
      .innerJoin(tenant, eq(tenant.id, membership.tenantId))
      .where(
        and(
          eq(membership.utenteId, utenteId),
          eq(membership.stato, 'attivo'),
          sql`${membership.validoDal} <= now()`,
          sql`(${membership.validoAl} is null or ${membership.validoAl} > now())`,
          ne(tenant.stato, 'disdetto'),
          sql`${membership.ruolo}::text = any(${tenant.ruoliVerificaEmail})`,
        ),
      )
      .limit(1);
    return r !== undefined;
  });
}

/* Sfide del login in due fasi: password corretta, sessione non ancora aperta. */

const PREFISSO_SFIDA = 'codice-email:';
const PREFISSO_FALLITI = 'codice-email-falliti:';

const schemaSfida = z.object({
  utenteId: z.uuid(),
  /** HMAC del codice legato alla sfida: mai il codice in chiaro. */
  codiceHash: z.string().min(1),
  /** Millisecondi epoch (orologio dell'api). */
  codiceScadeIl: z.number().int(),
  inviatoIl: z.number().int(),
  invii: z.number().int().min(1),
  tentativi: z.number().int().min(0),
});
export type SfidaCodiceEmail = z.infer<typeof schemaSfida>;
/** Sfida letta: `valore` è il JSON salvato, per gli aggiornamenti condizionati. */
export type SfidaCodiceLetta = SfidaCodiceEmail & { valore: string };

/** Salva la sfida con l'hash del token del cookie (mai il token in chiaro). */
export async function creaSfidaCodiceEmail(
  db: Db,
  hashToken: string,
  sfida: SfidaCodiceEmail,
  scadeIl: Date,
): Promise<void> {
  await db.insert(verificaAuth).values({
    identificatore: PREFISSO_SFIDA + hashToken,
    valore: JSON.stringify(schemaSfida.parse(sfida)),
    scadeIl,
  });
}

/** Sfida valida e non scaduta, o `null`. */
export async function leggiSfidaCodiceEmail(
  db: Db,
  hashToken: string,
): Promise<SfidaCodiceLetta | null> {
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
  let letto;
  try {
    letto = schemaSfida.safeParse(JSON.parse(r.valore));
  } catch {
    return null;
  }
  return letto.success ? { ...letto.data, valore: r.valore } : null;
}

/**
 * Sostituisce la sfida solo se nel frattempo non è cambiata (`letta.valore`): due richieste
 * concorrenti non contano come una. `false` ⇒ cambiata o eliminata.
 */
export async function aggiornaSfidaCodiceEmail(
  db: Db,
  hashToken: string,
  letta: SfidaCodiceLetta,
  nuova: SfidaCodiceEmail,
): Promise<boolean> {
  const righe = await db
    .update(verificaAuth)
    .set({ valore: JSON.stringify(schemaSfida.parse(nuova)), aggiornatoIl: sql`now()` })
    .where(
      and(
        eq(verificaAuth.identificatore, PREFISSO_SFIDA + hashToken),
        eq(verificaAuth.valore, letta.valore),
      ),
    )
    .returning({ id: verificaAuth.id });
  return righe.length === 1;
}

/** Elimina la sfida; `true` se c'era (serve a usarla una sola volta). */
export async function eliminaSfidaCodiceEmail(db: Db, hashToken: string): Promise<boolean> {
  const righe = await db
    .delete(verificaAuth)
    .where(eq(verificaAuth.identificatore, PREFISSO_SFIDA + hashToken))
    .returning({ id: verificaAuth.id });
  return righe.length > 0;
}

/* Blocco dell'account per troppi codici errati (tutte le sfide dell'utente). */

const schemaFalliti = z.object({ falliti: z.number().int().min(1) });

/**
 * Conta un codice errato dell'utente nella finestra corrente (la prima errata la apre).
 * Restituisce i codici errati della finestra. Serializzato per utente (lock di transazione).
 */
export function registraCodiceEmailErrato(
  db: Db,
  utenteId: string,
  finestraSecondi: number,
): Promise<number> {
  const identificatore = PREFISSO_FALLITI + utenteId;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${identificatore}))`);
    const [r] = await tx
      .select({ valore: verificaAuth.valore })
      .from(verificaAuth)
      .where(
        and(eq(verificaAuth.identificatore, identificatore), gt(verificaAuth.scadeIl, sql`now()`)),
      );
    const prima = r ? schemaFalliti.safeParse(JSON.parse(r.valore)) : null;
    if (!prima?.success) {
      await tx.delete(verificaAuth).where(eq(verificaAuth.identificatore, identificatore));
      await tx.insert(verificaAuth).values({
        identificatore,
        valore: JSON.stringify({ falliti: 1 }),
        scadeIl: sql`now() + make_interval(secs => ${finestraSecondi})`,
      });
      return 1;
    }
    const falliti = prima.data.falliti + 1;
    await tx
      .update(verificaAuth)
      .set({ valore: JSON.stringify({ falliti }), aggiornatoIl: sql`now()` })
      .where(eq(verificaAuth.identificatore, identificatore));
    return falliti;
  });
}

/** Fine del blocco se l'utente ha raggiunto `massimo` codici errati nella finestra, o `null`. */
export async function bloccoCodiceEmail(
  db: Db,
  utenteId: string,
  massimo: number,
): Promise<Date | null> {
  const [r] = await db
    .select({ valore: verificaAuth.valore, scadeIl: verificaAuth.scadeIl })
    .from(verificaAuth)
    .where(
      and(
        eq(verificaAuth.identificatore, PREFISSO_FALLITI + utenteId),
        gt(verificaAuth.scadeIl, sql`now()`),
      ),
    );
  if (!r) return null;
  const letto = schemaFalliti.safeParse(JSON.parse(r.valore));
  return letto.success && letto.data.falliti >= massimo ? r.scadeIl : null;
}

/** Azzera i codici errati dell'utente (accesso riuscito). */
export async function azzeraCodiceEmailErrato(db: Db, utenteId: string): Promise<void> {
  await db.delete(verificaAuth).where(eq(verificaAuth.identificatore, PREFISSO_FALLITI + utenteId));
}

/**
 * Sblocco assistito (operatore della piattaforma, F-236): per l'utente con questa email azzera i
 * codici errati e annulla le sfide in corso. `null` se l'email non corrisponde a nessun utente.
 */
export async function sbloccaCodiceEmail(
  db: Db,
  email: string,
): Promise<{ utenteId: string; sfideAnnullate: number } | null> {
  const [u] = await db.select({ id: utente.id }).from(utente).where(eq(utente.email, email));
  if (!u) return null;
  await azzeraCodiceEmailErrato(db, u.id);
  const righe = await db
    .delete(verificaAuth)
    .where(
      // CASE: il cast a jsonb solo sulle righe delle sfide (le altre non sono per forza JSON).
      sql`case when ${verificaAuth.identificatore} like ${`${PREFISSO_SFIDA}%`}
        then (${verificaAuth.valore}::jsonb ->> 'utenteId') = ${u.id} else false end`,
    )
    .returning({ id: verificaAuth.id });
  return { utenteId: u.id, sfideAnnullate: righe.length };
}

/* Impostazione dell'azienda (dentro `withTenant`: la RLS di `tenant` la limita al contesto). */

/** Ruoli dell'azienda per cui serve il codice via email, o `null` se il tenant non è visibile. */
export async function leggiRuoliVerificaEmail(tx: Tx, tenantId: string): Promise<string[] | null> {
  const [r] = await tx
    .select({ ruoli: tenant.ruoliVerificaEmail })
    .from(tenant)
    .where(eq(tenant.id, tenantId));
  return r ? r.ruoli : null;
}

/** Sostituisce i ruoli; restituisce prima e dopo (per l'audit), o `null` se il tenant manca. */
export async function impostaRuoliVerificaEmail(
  tx: Tx,
  tenantId: string,
  ruoli: string[],
): Promise<{ prima: string[]; dopo: string[] } | null> {
  const prima = await leggiRuoliVerificaEmail(tx, tenantId);
  if (prima === null) return null;
  const [r] = await tx
    .update(tenant)
    .set({ ruoliVerificaEmail: ruoli, aggiornatoIl: sql`now()` })
    .where(eq(tenant.id, tenantId))
    .returning({ ruoli: tenant.ruoliVerificaEmail });
  return r ? { prima, dopo: r.ruoli } : null;
}
