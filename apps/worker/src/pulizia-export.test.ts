/** Pulizia delle esportazioni (F-162) su PostgreSQL reale e cartella locale. */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobPuliziaExport, NOME_PULIZIA_EXPORT_TENANT } from './pulizia-export.js';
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
  cartella = await mkdtemp(join(tmpdir(), 'haccp-export-'));
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  await rm(cartella, { recursive: true, force: true });
});

function esegui(tenantId: string) {
  const job = jobPuliziaExport({ elimina: eliminatoreStorage({ tipo: 'locale', cartella }) }).find(
    (j) => j.nome === NOME_PULIZIA_EXPORT_TENANT,
  ) as DefinizioneJob<{ tenantId: string }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.resolve(null),
  };
  return job.esegui({ tenantId }, ctx);
}

async function azienda() {
  const tenantId = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  const esportazione = async (o: { stato: string; scade?: string; oreFa?: number }) => {
    const id = randomUUID();
    let fileId: string | null = null;
    let percorso: string | null = null;
    if (o.stato === 'completato') {
      fileId = randomUUID();
      const chiave = `t/${tenantId}/${fileId}`;
      percorso = join(cartella, chiave);
      await mkdir(dirname(percorso), { recursive: true });
      await writeFile(percorso, '%PDF-1.7');
      await admin`insert into file (id, tenant_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
        values (${fileId}, ${tenantId}, 'export', ${chiave}, 'p.pdf', 'application/pdf', 8, ${'a'.repeat(64)}, 'caricato', ${utente})`;
    }
    await admin`insert into export_job (id, tenant_id, richiesto_da, tipo, stato, file_id, scade_il, creato_il)
      values (${id}, ${tenantId}, ${utente}, 'prova', ${o.stato}, ${fileId},
        ${o.scade ?? null}::timestamptz, now() - make_interval(hours => ${o.oreFa ?? 0}))`;
    return { id, fileId, percorso };
  };
  return { tenantId, esportazione };
}

const riga = async (id: string) =>
  (
    await admin<{ stato: string; file_id: string | null }[]>`
      select stato, file_id from export_job where id = ${id}`
  )[0];

describe('pulizia-export', () => {
  it('elimina i PDF scaduti, lascia i validi; chiude le richieste bloccate; solo il proprio tenant', async () => {
    const a = await azienda();
    const b = await azienda();
    const scaduto = await a.esportazione({ stato: 'completato', scade: '2020-01-01T00:00:00Z' });
    const valido = await a.esportazione({ stato: 'completato', scade: '2999-01-01T00:00:00Z' });
    const bloccato = await a.esportazione({ stato: 'in_coda', oreFa: 3 });
    const recente = await a.esportazione({ stato: 'in_corso' });
    const altrui = await b.esportazione({ stato: 'completato', scade: '2020-01-01T00:00:00Z' });
    await esegui(a.tenantId);

    expect(await riga(scaduto.id)).toEqual({ stato: 'completato', file_id: null });
    expect(existsSync(scaduto.percorso ?? '')).toBe(false);
    expect(await admin`select 1 from file where id = ${scaduto.fileId ?? ''}`).toHaveLength(0);
    expect(await riga(valido.id)).toEqual({ stato: 'completato', file_id: valido.fileId });
    expect(existsSync(valido.percorso ?? '')).toBe(true);
    expect((await riga(bloccato.id))?.stato).toBe('errore');
    expect((await riga(recente.id))?.stato).toBe('in_corso');
    expect(await riga(altrui.id)).toEqual({ stato: 'completato', file_id: altrui.fileId });
    expect(existsSync(altrui.percorso ?? '')).toBe(true);
    // Idempotente.
    await esegui(a.tenantId);
    expect(await riga(valido.id)).toEqual({ stato: 'completato', file_id: valido.fileId });
  });
});
