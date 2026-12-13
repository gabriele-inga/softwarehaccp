/** Eventi di accesso con catena hash di piattaforma (F-121), su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { auditAccesso, verificaCatenaAccessi } from './audit-accessi.js';
import { creaDb, type ConnessioneDb } from './client.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;

interface RigaAccesso {
  progressivo: string;
  utente_id: string | null;
  azione: string;
  email: string | null;
  ip: string | null;
  user_agent: string | null;
  request_id: string | null;
  hash_prec: string | null;
  hash: string;
  il: Date;
}

interface EsitoSql {
  righe: string;
  primo_anello_rotto: string | null;
  motivo: string | null;
}

async function erroreDi(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ''}`;
  }
  throw new Error('la promessa doveva fallire');
}

async function nuovoUtente(): Promise<string> {
  const id = randomUUID();
  await admin`insert into utente (id, email) values (${id}, ${`${id}@esempio.test`})`;
  return id;
}

function righeDi(utenteId: string) {
  return admin<RigaAccesso[]>`
    select * from audit_accessi where utente_id = ${utenteId} order by progressivo`;
}

class Annulla extends Error {}

/**
 * Manomissione "da superutente" (trigger spenti) e verifica nella stessa transazione, poi
 * rollback: la catena è unica per tutta la piattaforma e deve restare valida per gli altri test.
 */
async function verificaDopoManomissione(
  manomissione: (s: postgres.TransactionSql) => Promise<unknown>,
): Promise<EsitoSql | undefined> {
  let esito: EsitoSql | undefined;
  try {
    await admin.begin(async (s) => {
      await s`set local session_replication_role = replica`;
      await manomissione(s);
      await s`set local session_replication_role = origin`;
      [esito] = await s<EsitoSql[]>`select * from audit_accessi_verifica()`;
      throw new Annulla();
    });
  } catch (e) {
    if (!(e instanceof Annulla)) throw e;
  }
  return esito;
}

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 5 });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('audit accessi: scrittura', () => {
  it('registra login e logout con utente, metadati e ora del server, senza email', async () => {
    const utente = await nuovoUtente();
    const inizio = Date.now();
    const meta = { ip: '203.0.113.7', userAgent: 'Vitest/1.0', requestId: 'req-1' };
    await auditAccesso(conn.db, { azione: 'login', utenteId: utente, ...meta });
    await auditAccesso(conn.db, { azione: 'logout', utenteId: utente, ...meta });

    const righe = await righeDi(utente);
    expect(righe.map((r) => r.azione)).toEqual(['login', 'logout']);
    for (const r of righe) {
      expect(r).toMatchObject({
        email: null,
        ip: '203.0.113.7',
        user_agent: 'Vitest/1.0',
        request_id: 'req-1',
      });
      expect(r.il.getTime()).toBeGreaterThanOrEqual(inizio - 5000);
      expect(r.hash).toMatch(/^[0-9a-f]{64}$/);
    }
    const [primo, secondo] = righe;
    expect(Number(secondo?.progressivo)).toBeGreaterThan(Number(primo?.progressivo));
  });

  it("un login fallito registra l'email tentata e nessun utente", async () => {
    const email = `  ${randomUUID()}@Esempio.test `;
    await auditAccesso(conn.db, { azione: 'login_fallito', email, ip: '198.51.100.1' });
    const [riga] = await admin<RigaAccesso[]>`
      select * from audit_accessi where email = ${email.trim()}`;
    expect(riga).toMatchObject({ azione: 'login_fallito', utente_id: null, ip: '198.51.100.1' });

    // Email assente o vuota: l'evento resta, l'email no.
    await auditAccesso(conn.db, { azione: 'login_fallito', email: null, requestId: 'vuota' });
    const [vuota] = await admin<RigaAccesso[]>`
      select * from audit_accessi where request_id = 'vuota'`;
    expect(vuota).toMatchObject({ azione: 'login_fallito', email: null, utente_id: null });
  });

  it('rifiuta eventi non validi e metadati troppo lunghi', async () => {
    const utente = await nuovoUtente();
    await expect(
      auditAccesso(conn.db, { azione: 'accesso' as 'login', utenteId: utente }),
    ).rejects.toThrow();
    await expect(
      auditAccesso(conn.db, { azione: 'login', utenteId: 'non-uuid' }),
    ).rejects.toThrow();
    await expect(
      auditAccesso(conn.db, { azione: 'login', utenteId: utente, userAgent: 'x'.repeat(513) }),
    ).rejects.toThrow();
    expect(await righeDi(utente)).toHaveLength(0);
  });

  it("il DB accetta l'email solo sui login falliti", async () => {
    const utente = await nuovoUtente();
    const msg = await erroreDi(
      conn.db.execute(sql`insert into audit_accessi (utente_id, azione, email, progressivo, hash)
        values (${utente}, 'login', 'x@esempio.test', 0, '')`),
    );
    expect(msg).toMatch(/audit_accessi_email/);
  });

  it('20 eventi concorrenti formano una catena senza buchi', async () => {
    const utente = await nuovoUtente();
    await Promise.all(
      Array.from({ length: 20 }, () =>
        auditAccesso(conn.db, { azione: 'login', utenteId: utente }),
      ),
    );
    expect(await righeDi(utente)).toHaveLength(20);
    expect(await verificaCatenaAccessi(conn.db)).toMatchObject({ valida: true });
  });
});

describe('audit accessi: permessi', () => {
  it('app_user può solo inserire: niente lettura, modifica, cancellazione né testa', async () => {
    for (const q of [
      sql`select * from audit_accessi`,
      sql`update audit_accessi set ip = 'x'`,
      sql`delete from audit_accessi`,
      sql`truncate audit_accessi`,
      sql`select * from audit_accessi_testa`,
      sql`update audit_accessi_testa set progressivo = 0`,
    ]) {
      expect(await erroreDi(conn.db.execute(q))).toMatch(/permission denied/);
    }
  });

  it('il trigger blocca UPDATE, DELETE e TRUNCATE anche al superutente', async () => {
    const utente = await nuovoUtente();
    await auditAccesso(conn.db, { azione: 'login', utenteId: utente });
    expect(
      await erroreDi(admin`update audit_accessi set ip = 'x' where utente_id = ${utente}`),
    ).toMatch(/audit_accessi è append-only/);
    expect(await erroreDi(admin`delete from audit_accessi where utente_id = ${utente}`)).toMatch(
      /append-only/,
    );
    expect(await erroreDi(admin`truncate audit_accessi`)).toMatch(/append-only/);
    expect(await righeDi(utente)).toHaveLength(1);
  });
});

describe('audit accessi: verifica della catena', () => {
  it('la catena è valida dopo scritture normali', async () => {
    const utente = await nuovoUtente();
    await auditAccesso(conn.db, { azione: 'registrazione', utenteId: utente });
    const esito = await verificaCatenaAccessi(conn.db);
    expect(esito.valida).toBe(true);
    expect(esito.righe).toBeGreaterThan(0);
  });

  it('F-130/F-236: l’operatore dello sblocco entra nell’hash (e nella verifica)', async () => {
    const utente = await nuovoUtente();
    await auditAccesso(conn.db, {
      azione: 'codice_email_sbloccato',
      utenteId: utente,
      operatore: 'Mario (supporto)',
    });
    await auditAccesso(conn.db, { azione: 'login', utenteId: utente });
    expect(await verificaCatenaAccessi(conn.db)).toMatchObject({ valida: true });
    const [riga] = await righeDi(utente);
    const p = Number(riga?.progressivo);
    const esito = await verificaDopoManomissione(
      (s) => s`update audit_accessi set operatore = 'Altro' where progressivo = ${p}`,
    );
    expect(esito).toMatchObject({ primo_anello_rotto: String(p), motivo: 'riga_alterata' });
    // Solo gli interventi assistiti possono avere l'operatore.
    const msg = await erroreDi(
      conn.db
        .execute(sql`insert into audit_accessi (utente_id, azione, operatore, progressivo, hash)
        values (${utente}, 'login', 'x', 0, '')`),
    );
    expect(msg).toMatch(/audit_accessi_operatore/);
  });

  it('rileva una riga alterata', async () => {
    const utente = await nuovoUtente();
    await auditAccesso(conn.db, { azione: 'login', utenteId: utente });
    await auditAccesso(conn.db, { azione: 'logout', utenteId: utente });
    const [riga] = await righeDi(utente);
    const p = Number(riga?.progressivo);
    const esito = await verificaDopoManomissione(
      (s) => s`update audit_accessi set ip = '10.0.0.1' where progressivo = ${p}`,
    );
    expect(esito).toMatchObject({ primo_anello_rotto: String(p), motivo: 'riga_alterata' });
  });

  it("rileva l'hash ricalcolato, la riga cancellata in mezzo e la coda mancante", async () => {
    const utente = await nuovoUtente();
    await auditAccesso(conn.db, { azione: 'login', utenteId: utente });
    await auditAccesso(conn.db, { azione: 'logout', utenteId: utente });
    const [primo, secondo] = await righeDi(utente);
    const p1 = Number(primo?.progressivo);
    const p2 = Number(secondo?.progressivo);

    expect(
      await verificaDopoManomissione(async (s) => {
        await s`update audit_accessi set azione = 'logout' where progressivo = ${p1}`;
        await s`update audit_accessi a set hash = audit_accessi_hash(a) where progressivo = ${p1}`;
      }),
    ).toMatchObject({ primo_anello_rotto: String(p1 + 1), motivo: 'catena_interrotta' });

    expect(
      await verificaDopoManomissione((s) => s`delete from audit_accessi where progressivo = ${p1}`),
    ).toMatchObject({ primo_anello_rotto: String(p1 + 1), motivo: 'catena_interrotta' });

    // p2 è l'ultima riga della catena: cancellarla lascia la testa più avanti.
    expect(
      await verificaDopoManomissione((s) => s`delete from audit_accessi where progressivo = ${p2}`),
    ).toMatchObject({ primo_anello_rotto: String(p2), motivo: 'coda_mancante' });

    // Le manomissioni sono state annullate: la catena reale è ancora valida.
    expect(await verificaCatenaAccessi(conn.db)).toMatchObject({ valida: true });
  });
});
