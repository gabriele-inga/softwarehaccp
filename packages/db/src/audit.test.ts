/** Audit log append-only con catena hash (F-005): unità sul diff, integrazione su PostgreSQL. */
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { audit, diffAudit, eSegreto, SEGRETO_OMESSO, verificaCatenaAudit } from './audit.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { UTENTE_SISTEMA, withTenant, type ContestoTenant } from './contesto.js';
import { sede } from './schema.js';

describe('diffAudit', () => {
  it('con prima e dopo registra solo i campi cambiati', () => {
    expect(
      diffAudit(
        { nome: 'Centro', comune: 'Roma', cap: '00100' },
        { nome: 'Centro', comune: 'Milano', cap: '20100' },
      ),
    ).toEqual({
      prima: { comune: 'Roma', cap: '00100' },
      dopo: { comune: 'Milano', cap: '20100' },
    });
    expect(diffAudit({ a: 1, b: { x: [1, 2] } }, { b: { x: [1, 2] }, a: 1 })).toEqual({
      prima: {},
      dopo: {},
    });
  });

  it('campi aggiunti o rimossi, date e undefined come nel jsonb', () => {
    const il = new Date('2026-09-29T10:00:00.000Z');
    expect(diffAudit({ a: 1, via: undefined }, { a: 1, b: il })).toEqual({
      prima: { b: null },
      dopo: { b: '2026-09-29T10:00:00.000Z' },
    });
  });

  it("in creazione o eliminazione restituisce l'oggetto intero", () => {
    expect(diffAudit(null, { nome: 'x' })).toEqual({ prima: null, dopo: { nome: 'x' } });
    expect(diffAudit({ nome: 'x' }, undefined)).toEqual({ prima: { nome: 'x' }, dopo: null });
  });

  it('non registra mai i segreti, ma registra che sono cambiati', () => {
    const d = diffAudit(
      { ruolo: 'dipendente', pinHash: '$argon2id$vecchio', dati: { accessToken: 't1' } },
      { ruolo: 'dipendente', pinHash: '$argon2id$nuovo', dati: { accessToken: 't2', nota: 'n' } },
    );
    expect(d).toEqual({
      prima: { pinHash: SEGRETO_OMESSO, dati: { accessToken: SEGRETO_OMESSO } },
      dopo: { pinHash: SEGRETO_OMESSO, dati: { accessToken: SEGRETO_OMESSO, nota: 'n' } },
    });
    expect(JSON.stringify(diffAudit(null, { password_hash: 'h', token: 't' }))).not.toMatch(
      /"h"|"t"/,
    );
  });

  it('riconosce le chiavi dei segreti', () => {
    for (const k of ['password', 'passwordHash', 'password_hash', 'pin', 'pin_hash', 'token'])
      expect(eSegreto(k), k).toBe(true);
    for (const k of ['refreshToken', 'id_token', 'segretoTotp', 'clientSecret'])
      expect(eSegreto(k), k).toBe(true);
    for (const k of ['nome', 'hash', 'hashContenuto', 'pinned', 'spinta', 'motivo'])
      expect(eSegreto(k), k).toBe(false);
  });
});

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;

async function erroreDi(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { cause?: Error };
    return `${err.message} ${err.cause?.message ?? ''}`;
  }
  throw new Error('la promessa doveva fallire');
}

/** Tenant nuovo con due sedi e un utente: ogni test ha la propria catena. */
async function nuovoTenant() {
  const t = {
    tenantId: randomUUID(),
    sede1: randomUUID(),
    sede2: randomUUID(),
    utente: randomUUID(),
  };
  await admin`insert into tenant (id, ragione_sociale) values (${t.tenantId}, 'Audit srl')`;
  await admin`insert into sede (id, tenant_id, nome) values
    (${t.sede1}, ${t.tenantId}, 'Uno'), (${t.sede2}, ${t.tenantId}, 'Due')`;
  await admin`insert into utente (id, email) values (${t.utente}, ${`${t.utente}@esempio.test`})`;
  const ctx: ContestoTenant = { tenantId: t.tenantId, userId: t.utente, sedi: '*' };
  return { ...t, ctx };
}

function righe(tenantId: string) {
  return admin<{ progressivo: string; prima: unknown; hash_prec: string | null; hash: string }[]>`
    select progressivo, prima, hash_prec, hash
    from audit_log where tenant_id = ${tenantId} order by progressivo`;
}

async function scrivi(ctx: ContestoTenant, n: number) {
  for (let i = 0; i < n; i++)
    await withTenant(conn.db, ctx, (tx) =>
      audit(tx, ctx, { azione: 'modifica', entitaTipo: 'prova', dopo: { i } }),
    );
}

/** Manomissione "da superutente": session_replication_role = replica spegne i trigger. */
async function manometti(query: (s: postgres.TransactionSql) => Promise<unknown>) {
  await admin.begin(async (s) => {
    await s`set local session_replication_role = replica`;
    await query(s);
  });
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

describe('audit: scrittura', () => {
  it('scrive nella stessa transazione della modifica, con diff, metadati e ora del server', async () => {
    const t = await nuovoTenant();
    const inizio = Date.now();
    await withTenant(conn.db, t.ctx, async (tx) => {
      const [vecchia] = await tx.select().from(sede).where(eq(sede.id, t.sede1));
      const [nuova] = await tx
        .update(sede)
        .set({ comune: 'Parma' })
        .where(eq(sede.id, t.sede1))
        .returning();
      await audit(
        tx,
        { ...t.ctx, ip: '203.0.113.7', userAgent: 'vitest', requestId: 'req-1' },
        {
          azione: 'modifica',
          entitaTipo: 'sede',
          entitaId: t.sede1,
          sedeId: t.sede1,
          prima: vecchia,
          dopo: nuova,
          motivo: 'trasferimento',
        },
      );
    });
    const [r] = await admin`select * from audit_log where tenant_id = ${t.tenantId}`;
    expect(r).toMatchObject({
      progressivo: '1',
      utente_id: t.utente,
      sede_id: t.sede1,
      azione: 'modifica',
      entita_tipo: 'sede',
      entita_id: t.sede1,
      prima: { comune: null },
      dopo: { comune: 'Parma' },
      motivo: 'trasferimento',
      ip: '203.0.113.7',
      user_agent: 'vitest',
      request_id: 'req-1',
      hash_prec: null,
    });
    expect(r?.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((r?.il as Date).getTime()).toBeGreaterThanOrEqual(inizio - 5000);
  });

  it('rollback della transazione ⇒ né modifica né audit, e la catena non avanza', async () => {
    const t = await nuovoTenant();
    await expect(
      withTenant(conn.db, t.ctx, async (tx) => {
        await tx.update(sede).set({ nome: 'annullata' }).where(eq(sede.id, t.sede1));
        await audit(tx, t.ctx, { azione: 'modifica', entitaTipo: 'sede', entitaId: t.sede1 });
        throw new Error('errore dopo la scrittura');
      }),
    ).rejects.toThrow('errore dopo la scrittura');
    expect(await righe(t.tenantId)).toEqual([]);
    const [s] = await admin<{ nome: string }[]>`select nome from sede where id = ${t.sede1}`;
    expect(s?.nome).toBe('Uno');

    await scrivi(t.ctx, 1);
    expect((await righe(t.tenantId)).map((r) => r.progressivo)).toEqual(['1']);
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 1 });
  });

  it('concatena le righe: progressivo per tenant e hash_prec = hash della precedente', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 3);
    const r = await righe(t.tenantId);
    expect(r.map((x) => x.progressivo)).toEqual(['1', '2', '3']);
    expect(r[0]?.hash_prec).toBeNull();
    expect(r[1]?.hash_prec).toBe(r[0]?.hash);
    expect(r[2]?.hash_prec).toBe(r[1]?.hash);
    expect(new Set(r.map((x) => x.hash)).size).toBe(3);
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 3 });
  });

  it('inserimenti concorrenti nello stesso tenant producono una catena valida', async () => {
    const t = await nuovoTenant();
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        withTenant(conn.db, t.ctx, (tx) =>
          audit(tx, t.ctx, { azione: 'crea', entitaTipo: 'prova', dopo: { i } }),
        ),
      ),
    );
    const r = await righe(t.tenantId);
    expect(r.map((x) => Number(x.progressivo))).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 20 });
  });

  it('i segreti non arrivano nel database', async () => {
    const t = await nuovoTenant();
    await withTenant(conn.db, t.ctx, (tx) =>
      audit(tx, t.ctx, {
        azione: 'reset_pin',
        entitaTipo: 'membership',
        prima: { pinHash: '$argon2id$segreto-vecchio' },
        dopo: { pinHash: '$argon2id$segreto-nuovo' },
      }),
    );
    const [r] = await righe(t.tenantId);
    expect(r?.prima).toEqual({ pinHash: SEGRETO_OMESSO });
    const [grezza] = await admin<{ riga: string }[]>`
      select row_to_json(a)::text as riga from audit_log a where tenant_id = ${t.tenantId}`;
    expect(grezza?.riga).not.toMatch(/segreto-/);
  });

  it('rifiuta voci non valide', async () => {
    const t = await nuovoTenant();
    await expect(
      withTenant(conn.db, t.ctx, (tx) =>
        audit(tx, t.ctx, { azione: "x'; drop table audit_log; --", entitaTipo: 'sede' }),
      ),
    ).rejects.toThrow();
    await expect(
      withTenant(conn.db, t.ctx, (tx) =>
        audit(tx, t.ctx, { azione: 'crea', entitaTipo: 'sede', entitaId: 'non-uuid' }),
      ),
    ).rejects.toThrow();
    expect(await righe(t.tenantId)).toEqual([]);
  });
});

describe('audit: append-only', () => {
  it('app_user non può modificare né cancellare, e non tocca la testa della catena', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 1);
    for (const q of [
      sql`update audit_log set motivo = 'x'`,
      sql`delete from audit_log`,
      sql`truncate audit_log`,
      sql`select * from audit_catena`,
      sql`update audit_catena set progressivo = 0`,
    ]) {
      const msg = await erroreDi(withTenant(conn.db, t.ctx, (tx) => tx.execute(q)));
      expect(msg).toMatch(/permission denied/);
    }
  });

  it('il trigger blocca UPDATE, DELETE e TRUNCATE anche al superutente', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 1);
    expect(
      await erroreDi(admin`update audit_log set motivo = 'x' where tenant_id = ${t.tenantId}`),
    ).toMatch(/append-only/);
    expect(await erroreDi(admin`delete from audit_log where tenant_id = ${t.tenantId}`)).toMatch(
      /append-only/,
    );
    expect(await erroreDi(admin`truncate audit_log`)).toMatch(/append-only/);
    expect(await righe(t.tenantId)).toHaveLength(1);
  });
});

describe('audit: verifica della catena', () => {
  it('rileva una riga alterata', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 4);
    await manometti(
      (s) =>
        s`update audit_log set dopo = '{"i": 99}' where tenant_id = ${t.tenantId} and progressivo = 2`,
    );
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({
      valida: false,
      righe: 4,
      primoAnelloRotto: 2,
      motivo: 'riga_alterata',
    });
  });

  it("rileva l'alterazione anche se l'hash della riga è stato ricalcolato", async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 3);
    await manometti(async (s) => {
      await s`update audit_log set motivo = 'falso' where tenant_id = ${t.tenantId} and progressivo = 1`;
      await s`update audit_log a set hash = audit_hash(a)
              where tenant_id = ${t.tenantId} and progressivo = 1`;
    });
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toMatchObject({
      valida: false,
      primoAnelloRotto: 2,
      motivo: 'catena_interrotta',
    });
  });

  it('rileva una riga cancellata in mezzo e la coda cancellata', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 4);
    await manometti(
      (s) => s`delete from audit_log where tenant_id = ${t.tenantId} and progressivo = 2`,
    );
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({
      valida: false,
      righe: 3,
      primoAnelloRotto: 3,
      motivo: 'catena_interrotta',
    });

    const u = await nuovoTenant();
    await scrivi(u.ctx, 3);
    await manometti(
      (s) => s`delete from audit_log where tenant_id = ${u.tenantId} and progressivo = 3`,
    );
    expect(await verificaCatenaAudit(conn.db, u.ctx)).toEqual({
      valida: false,
      righe: 2,
      primoAnelloRotto: 3,
      motivo: 'coda_mancante',
    });
  });

  it('una catena vuota è valida; la verifica richiede tutte le sedi', async () => {
    const t = await nuovoTenant();
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 0 });
    await expect(verificaCatenaAudit(conn.db, { ...t.ctx, sedi: [t.sede1] })).rejects.toThrow(
      /tutte le sedi/,
    );
  });
});

describe('audit: isolamento tenant e sede', () => {
  it("un tenant non legge né scrive l'audit di un altro, e le catene sono separate", async () => {
    const a = await nuovoTenant();
    const b = await nuovoTenant();
    await scrivi(a.ctx, 2);
    await scrivi(b.ctx, 1);
    const visteDaB = await withTenant(conn.db, b.ctx, (tx) =>
      tx.execute<{ tenant_id: string; progressivo: string }>(
        sql`select tenant_id, progressivo from audit_log`,
      ),
    );
    expect([...visteDaB]).toEqual([{ tenant_id: b.tenantId, progressivo: '1' }]);

    // Scrivere nella catena di A dal contesto di B: bloccato dal trigger (e dalla RLS).
    const msg = await erroreDi(
      withTenant(conn.db, b.ctx, (tx) =>
        tx.execute(sql`insert into audit_log (tenant_id, azione, entita_tipo, progressivo, hash)
                       values (${a.tenantId}, 'crea', 'sede', 0, '')`),
      ),
    );
    expect(msg).toMatch(/tenant del contesto|row-level security/);
    expect(await verificaCatenaAudit(conn.db, a.ctx)).toEqual({ valida: true, righe: 2 });
    expect(await verificaCatenaAudit(conn.db, b.ctx)).toEqual({ valida: true, righe: 1 });
  });

  it('senza contesto non si legge né si scrive nulla', async () => {
    const a = await nuovoTenant();
    await scrivi(a.ctx, 1);
    expect([...(await conn.db.execute(sql`select * from audit_log`))]).toEqual([]);
    const msg = await erroreDi(
      conn.db.execute(sql`insert into audit_log (tenant_id, azione, entita_tipo, progressivo, hash)
                          values (${a.tenantId}, 'crea', 'sede', 0, '')`),
    );
    expect(msg).toMatch(/tenant del contesto|row-level security/);
  });

  it('con ambito sede limitato scrive nelle proprie sedi e senza sede, legge solo le proprie sedi', async () => {
    const t = await nuovoTenant();
    const ctxSede1: ContestoTenant = { ...t.ctx, sedi: [t.sede1] };
    await withTenant(conn.db, t.ctx, (tx) =>
      audit(tx, t.ctx, { azione: 'crea', entitaTipo: 'sede', sedeId: t.sede2 }),
    );
    await withTenant(conn.db, ctxSede1, async (tx) => {
      await audit(tx, ctxSede1, { azione: 'crea', entitaTipo: 'prova', sedeId: t.sede1 });
      await audit(tx, ctxSede1, { azione: 'login', entitaTipo: 'utente' });
    });
    const msg = await erroreDi(
      withTenant(conn.db, ctxSede1, (tx) =>
        audit(tx, ctxSede1, { azione: 'crea', entitaTipo: 'prova', sedeId: t.sede2 }),
      ),
    );
    expect(msg).toMatch(/row-level security/);

    const viste = await withTenant(conn.db, ctxSede1, (tx) =>
      tx.execute<{ sede_id: string | null }>(sql`select sede_id from audit_log`),
    );
    expect([...viste]).toEqual([{ sede_id: t.sede1 }]);
    // La catena continua anche se chi scrive non vede tutte le righe.
    expect((await righe(t.tenantId)).map((r) => r.progressivo)).toEqual(['1', '2', '3']);
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 3 });
  });
});

describe('audit: attore sistema (F-127)', () => {
  it('nel contesto di sistema scrive utente_id nullo e attore sistema, catena valida', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 1);
    const sistema: ContestoTenant = { tenantId: t.tenantId, userId: UTENTE_SISTEMA, sedi: '*' };
    await scrivi(sistema, 2);
    await scrivi(t.ctx, 1);

    const r = await admin<{ utente_id: string | null; attore: string }[]>`
      select utente_id, attore from audit_log where tenant_id = ${t.tenantId} order by progressivo`;
    expect(r).toEqual([
      { utente_id: t.utente, attore: 'utente' },
      { utente_id: null, attore: 'sistema' },
      { utente_id: null, attore: 'sistema' },
      { utente_id: t.utente, attore: 'utente' },
    ]);
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 4 });
  });

  it("l'hash delle righe utente non dipende dalla nuova colonna", async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 1);
    // Stessa formula della 0007 (senza `attore`): le righe già scritte restano valide.
    const [r] = await admin<{ uguale: boolean }[]>`
      select a.hash = encode(sha256(convert_to(coalesce(a.hash_prec, '') || jsonb_build_object(
        'tenant_id', a.tenant_id, 'progressivo', a.progressivo,
        'il', to_char(a.il AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
        'sede_id', a.sede_id, 'utente_id', a.utente_id, 'dispositivo_id', a.dispositivo_id,
        'azione', a.azione, 'entita_tipo', a.entita_tipo, 'entita_id', a.entita_id,
        'prima', a.prima, 'dopo', a.dopo, 'motivo', a.motivo, 'ip', a.ip,
        'user_agent', a.user_agent, 'request_id', a.request_id)::text, 'UTF8')), 'hex') as uguale
      from audit_log a where a.tenant_id = ${t.tenantId}`;
    expect(r?.uguale).toBe(true);
  });

  it("cambiare l'attore di una riga rompe la catena", async () => {
    const t = await nuovoTenant();
    const sistema: ContestoTenant = { tenantId: t.tenantId, userId: UTENTE_SISTEMA, sedi: '*' };
    await scrivi(sistema, 2);
    await manometti(
      (s) =>
        s`update audit_log set attore = 'utente', utente_id = ${t.utente}
          where tenant_id = ${t.tenantId} and progressivo = 1`,
    );
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toMatchObject({
      valida: false,
      primoAnelloRotto: 1,
      motivo: 'riga_alterata',
    });
  });

  it('un utente non può scrivere come sistema, né il sistema come utente', async () => {
    const t = await nuovoTenant();
    const fintoSistema = withTenant(conn.db, t.ctx, (tx) =>
      tx.execute(sql`insert into audit_log (tenant_id, utente_id, attore, azione, entita_tipo,
        progressivo, hash) values (${t.tenantId}, null, 'sistema', 'modifica', 'prova', 0, '')`),
    );
    expect(await erroreDi(fintoSistema)).toMatch(/attore sistema/);

    const sistema: ContestoTenant = { tenantId: t.tenantId, userId: UTENTE_SISTEMA, sedi: '*' };
    const sistemaSenzaAttore = withTenant(conn.db, sistema, (tx) =>
      tx.execute(sql`insert into audit_log (tenant_id, utente_id, attore, azione, entita_tipo,
        progressivo, hash) values (${t.tenantId}, null, 'utente', 'modifica', 'prova', 0, '')`),
    );
    expect(await erroreDi(sistemaSenzaAttore)).toMatch(/audit_log_attore/);
    expect(await righe(t.tenantId)).toEqual([]);
  });
});
