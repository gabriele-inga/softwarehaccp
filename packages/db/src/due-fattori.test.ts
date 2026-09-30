/** 2FA TOTP (F-011): RLS di `due_fattori` e operazioni atomiche, su PostgreSQL reale con `app_user`. */
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { statoDueFattori } from './accessi.js';
import { withUtente } from './contesto.js';
import {
  avviaDueFattori,
  confermaDueFattori,
  creaSfidaDueFattori,
  eliminaDueFattori,
  eliminaSfidaDueFattori,
  leggiDueFattori,
  leggiSfidaDueFattori,
  registraPassoTotp,
  tentativoFallitoSfida,
  usaCodiceBackup,
} from './due-fattori.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function nuovoUtente(): Promise<string> {
  const id = randomUUID();
  await admin`insert into utente (id, email) values (${id}, ${`${id}@esempio.test`})`;
  return id;
}

describe('due_fattori', () => {
  it('ogni utente vede e modifica solo la propria riga (RLS)', async () => {
    const a = await nuovoUtente();
    const b = await nuovoUtente();
    expect(await avviaDueFattori(conn.db, a, 'cifrato-a')).toBe(true);

    const vistiDaB = await withUtente(conn.db, b, (tx) =>
      tx.execute<{ n: number }>(sql`select count(*)::int as n from due_fattori`),
    );
    expect(vistiDaB[0]?.n).toBe(0);
    expect(await eliminaDueFattori(conn.db, b)).toBe(false);
    // Scrittura per conto di un altro utente rifiutata dalla policy.
    await expect(
      withUtente(conn.db, b, (tx) =>
        tx.execute(sql`insert into due_fattori (utente_id, segreto_cifrato) values (${a}, 'x')`),
      ),
    ).rejects.toThrow();
    // Senza contesto nessuna riga.
    const senza = await conn.db.execute<{ n: number }>(
      sql`select count(*)::int as n from due_fattori`,
    );
    expect(senza[0]?.n).toBe(0);
    expect((await leggiDueFattori(conn.db, a))?.segretoCifrato).toBe('cifrato-a');
  });

  it('attivazione: riavviabile finché non confermata, poi il segreto non si sostituisce', async () => {
    const u = await nuovoUtente();
    expect(await avviaDueFattori(conn.db, u, 'primo')).toBe(true);
    expect(await avviaDueFattori(conn.db, u, 'secondo')).toBe(true);
    expect(await confermaDueFattori(conn.db, u, 100, ['h1', 'h2'])).toBe(true);
    expect(await confermaDueFattori(conn.db, u, 101, ['h3'])).toBe(false);
    expect(await avviaDueFattori(conn.db, u, 'terzo')).toBe(false);

    const letto = await leggiDueFattori(conn.db, u);
    expect(letto?.segretoCifrato).toBe('secondo');
    expect(letto?.attivataIl).toBeInstanceOf(Date);
    expect(letto?.codiciBackupRimasti).toBe(2);
  });

  it('un intervallo TOTP e un codice di backup valgono una sola volta', async () => {
    const u = await nuovoUtente();
    await avviaDueFattori(conn.db, u, 's');
    await confermaDueFattori(conn.db, u, 100, ['h1', 'h2']);
    expect(await registraPassoTotp(conn.db, u, 100)).toBe(false);
    expect(await registraPassoTotp(conn.db, u, 101)).toBe(true);
    expect(await registraPassoTotp(conn.db, u, 101)).toBe(false);
    expect(await registraPassoTotp(conn.db, u, 99)).toBe(false);

    expect(await usaCodiceBackup(conn.db, u, 'h1')).toBe(true);
    expect(await usaCodiceBackup(conn.db, u, 'h1')).toBe(false);
    expect(await usaCodiceBackup(conn.db, u, 'altro')).toBe(false);
    expect((await leggiDueFattori(conn.db, u))?.codiciBackupRimasti).toBe(1);
  });
});

describe('statoDueFattori', () => {
  it('richiesta solo con una membership attiva nei ruoli indicati', async () => {
    const u = await nuovoUtente();
    const t = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${t}, 'T')`;
    const stato = () => statoDueFattori(conn.db, u, ['admin', 'consulente']);
    expect(await stato()).toEqual({ richiesta: false, attiva: false });

    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${u}, ${t}, 'admin', 'sospeso', true)`;
    expect((await stato()).richiesta).toBe(false);
    await admin`update membership set stato = 'attivo' where utente_id = ${u}`;
    expect((await stato()).richiesta).toBe(true);

    await avviaDueFattori(conn.db, u, 's');
    expect((await stato()).attiva).toBe(false);
    await confermaDueFattori(conn.db, u, 1, []);
    expect(await stato()).toEqual({ richiesta: true, attiva: true });
  });
});

describe('sfide del login in due fasi', () => {
  it('conta i tentativi errati e sparisce al massimo', async () => {
    const u = await nuovoUtente();
    const h = randomUUID();
    await creaSfidaDueFattori(conn.db, h, u, new Date(Date.now() + 60_000));
    let s = await leggiSfidaDueFattori(conn.db, h);
    expect(s).toMatchObject({ utenteId: u, tentativi: 0 });
    if (!s) throw new Error('sfida assente');
    await tentativoFallitoSfida(conn.db, h, s, 2);
    s = await leggiSfidaDueFattori(conn.db, h);
    expect(s?.tentativi).toBe(1);
    if (!s) throw new Error('sfida assente');
    await tentativoFallitoSfida(conn.db, h, s, 2);
    expect(await leggiSfidaDueFattori(conn.db, h)).toBeNull();
  });

  it('scaduta ⇒ null; eliminata una sola volta', async () => {
    const u = await nuovoUtente();
    const h = randomUUID();
    await creaSfidaDueFattori(conn.db, h, u, new Date(Date.now() - 1000));
    expect(await leggiSfidaDueFattori(conn.db, h)).toBeNull();
    expect(await eliminaSfidaDueFattori(conn.db, h)).toBe(true);
    expect(await eliminaSfidaDueFattori(conn.db, h)).toBe(false);
  });
});
