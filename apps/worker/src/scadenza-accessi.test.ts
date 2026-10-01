/** Accessi a scadenza (F-024) su PostgreSQL reale: sospensione, audit di sistema, isolamento. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobScadenzaAccessi, NOME_SCADENZA_ACCESSI_TENANT } from './scadenza-accessi.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function esegui(tenantId: string) {
  const job = jobScadenzaAccessi().find(
    (j) => j.nome === NOME_SCADENZA_ACCESSI_TENANT,
  ) as DefinizioneJob<{ tenantId: string }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.resolve(null),
  };
  await job.esegui({ tenantId }, ctx);
}

async function azienda() {
  const tenantId = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
  const membro = async (ruolo: string, validoAl: Date | null) => {
    const utente = randomUUID();
    const id = randomUUID();
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, valido_al)
      values (${id}, ${utente}, ${tenantId}, ${ruolo}, 'attivo', true,
        now() - interval '30 days', ${validoAl})`;
    return id;
  };
  return { tenantId, membro };
}
const stato = async (id: string) =>
  (await admin<{ stato: string }[]>`select stato from membership where id = ${id}`)[0]?.stato;

describe('scadenza-accessi', () => {
  it('sospende solo le membership scadute del proprio tenant, con audit di sistema', async () => {
    const a = await azienda();
    const scaduto = await a.membro('auditor', new Date(Date.now() - 60_000));
    const valido = await a.membro('auditor', new Date(Date.now() + 86_400_000));
    const senza = await a.membro('dipendente', null);
    const b = await azienda();
    const altro = await b.membro('auditor', new Date(Date.now() - 60_000));

    await esegui(a.tenantId);
    expect(await stato(scaduto)).toBe('sospeso');
    expect(await stato(valido)).toBe('attivo');
    expect(await stato(senza)).toBe('attivo');
    expect(await stato(altro)).toBe('attivo');
    const voci = await admin<{ attore: string; azione: string }[]>`
      select attore, azione from audit_log where entita_id = ${scaduto}`;
    expect(voci).toEqual([{ attore: 'sistema', azione: 'sospendi_scaduta' }]);
  });
});
