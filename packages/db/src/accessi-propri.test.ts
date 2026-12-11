/** Eventi di accesso (F-080/F-124): l'utente vede solo i propri riusciti, l'operatore tutto. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { accessiOperatore, accessiPropri } from './accessi.js';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { auditAccesso } from './audit-accessi.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { UTENTE_SISTEMA, withUtente } from './contesto.js';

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

describe('eventi di accesso', () => {
  it('i propri eventi riusciti; mai quelli altrui né i falliti; operatore solo dal sistema', async () => {
    const giulia = randomUUID();
    const marco = randomUUID();
    const email = `${giulia}@esempio.test`;
    await admin`insert into utente (id, email) values (${giulia}, ${email}), (${marco}, ${`${marco}@esempio.test`})`;
    await auditAccesso(conn.db, {
      azione: 'login',
      utenteId: giulia,
      ip: '10.0.0.1',
      userAgent: 'Firefox',
    });
    await auditAccesso(conn.db, { azione: 'login_fallito', email, ip: '6.6.6.6' });
    await auditAccesso(conn.db, { azione: 'codice_email_fallito', utenteId: giulia });
    await auditAccesso(conn.db, { azione: 'logout', utenteId: giulia });
    await auditAccesso(conn.db, { azione: 'login', utenteId: marco, ip: '10.0.0.2' });

    const propri = await withUtente(conn.db, giulia, (tx) => accessiPropri(tx));
    expect(propri.map((a) => a.azione)).toEqual(['login', 'logout']);
    expect(propri[0]).toMatchObject({ ip: '10.0.0.1', userAgent: 'Firefox' });
    expect(JSON.stringify(propri)).not.toContain('6.6.6.6');
    expect(JSON.stringify(propri)).not.toContain('10.0.0.2');

    await expect(
      withUtente(conn.db, giulia, (tx) => accessiOperatore(tx, email, 10)),
    ).rejects.toThrow();
    const tutti = await withUtente(conn.db, UTENTE_SISTEMA, (tx) =>
      accessiOperatore(tx, email, 10),
    );
    expect(tutti.map((a) => a.azione)).toEqual([
      'logout',
      'codice_email_fallito',
      'login_fallito',
      'login',
    ]);
    expect(tutti.find((a) => a.azione === 'login_fallito')).toMatchObject({ email, ip: '6.6.6.6' });
  });
});
