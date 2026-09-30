/** Pulizia dei caricamenti non confermati (F-131) su PostgreSQL reale e cartella locale. */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobPuliziaCaricamenti, NOME_PULIZIA_CARICAMENTI_TENANT } from './pulizia-caricamenti.js';
import { eliminatoreStorage } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
let cartella: string;

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  cartella = await mkdtemp(join(tmpdir(), 'haccp-file-'));
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  await rm(cartella, { recursive: true, force: true });
});

async function esegui(tenantId: string) {
  const righe: unknown[] = [];
  const perTenant = jobPuliziaCaricamenti({
    ore: 24,
    elimina: eliminatoreStorage({ tipo: 'locale', cartella }),
  }).find((j) => j.nome === NOME_PULIZIA_CARICAMENTI_TENANT) as DefinizioneJob<{
    tenantId: string;
  }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: (_l, _m, dati) => righe.push(dati),
    accoda: () => Promise.resolve(null),
  };
  await perTenant.esegui({ tenantId }, ctx);
  return righe;
}

async function azienda() {
  const tenantId = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  /** File con oggetto su disco, nello stato e con l'età indicati. */
  const file = async (stato: 'in_attesa' | 'caricato', oreFa: number) => {
    const id = randomUUID();
    const chiave = `t/${tenantId}/${id}`;
    const percorso = join(cartella, chiave);
    await mkdir(dirname(percorso), { recursive: true });
    await writeFile(percorso, 'x');
    await admin`insert into file (id, tenant_id, funzionalita, chiave_storage, nome_originale, mime,
        dimensione, sha256, stato, caricato_da, caricato_il, creato_il)
      values (${id}, ${tenantId}, 'registri', ${chiave}, 'foto.jpg', 'image/jpeg', 1,
        ${'a'.repeat(64)}, ${stato}, ${utente},
        ${stato === 'caricato' ? new Date() : null}, now() - make_interval(hours => ${oreFa}))`;
    return { id, percorso };
  };
  return { tenantId, file };
}

const esiste = async (id: string) =>
  (await admin<{ n: number }[]>`select count(*)::int as n from file where id = ${id}`)[0]?.n === 1;

describe('pulizia-caricamenti', () => {
  it('elimina solo i file in attesa vecchi (DB e storage), nel proprio tenant', async () => {
    const a = await azienda();
    const vecchio = await a.file('in_attesa', 30);
    const recente = await a.file('in_attesa', 2);
    const confermato = await a.file('caricato', 100);
    const b = await azienda();
    const altroTenant = await b.file('in_attesa', 30);

    const log = await esegui(a.tenantId);
    expect(log).toEqual([{ tenantId: a.tenantId, ore: 24, file: 1 }]);
    expect(await esiste(vecchio.id)).toBe(false);
    expect(existsSync(vecchio.percorso)).toBe(false);
    for (const f of [recente, confermato, altroTenant]) {
      expect(await esiste(f.id)).toBe(true);
      expect(existsSync(f.percorso)).toBe(true);
    }
    // Di nuovo: nulla da fare, nessun log.
    expect(await esegui(a.tenantId)).toEqual([]);
  });
});
