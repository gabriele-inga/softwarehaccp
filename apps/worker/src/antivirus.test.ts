/**
 * F-100: scansione antivirus. Un finto clamd (stesso protocollo INSTREAM) riconosce la firma del
 * file di test EICAR come il vero ClamAV; il job registra l'esito, blocca il file infetto, lo
 * scrive nell'audit e avvisa gli amministratori.
 */
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { jobScansioneFile, scansioneClamd } from './antivirus.js';
import type { ContestoJob } from './coda.js';
import { archivioWorker } from './storage.js';

/**
 * File di test EICAR (standard, innocuo), composto a runtime per non tenere la firma intera nei
 * sorgenti (alcuni antivirus segnalerebbero il repository).
 */
const EICAR = Buffer.from(
  ['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-ANTIVIRUS', '-TEST-FILE!$H+H*'].join(''),
);

/** clamd finto: legge i blocchi INSTREAM e risponde come clamd. */
function clamdFinto(): Promise<{ server: Server; url: string }> {
  const server = createServer((s) => {
    let dati = Buffer.alloc(0);
    s.on('data', (d) => {
      dati = Buffer.concat([dati, d]);
      const comando = 'zINSTREAM\0';
      if (dati.subarray(0, comando.length).toString() !== comando) return;
      let i = comando.length;
      const contenuto: Buffer[] = [];
      while (i + 4 <= dati.length) {
        const n = dati.readUInt32BE(i);
        if (n === 0) {
          const tutto = Buffer.concat(contenuto);
          s.end(tutto.includes(EICAR) ? 'stream: Eicar-Test-Signature FOUND\0' : 'stream: OK\0');
          return;
        }
        if (i + 4 + n > dati.length) return;
        contenuto.push(dati.subarray(i + 4, i + 4 + n));
        i += 4 + n;
      }
    });
  });
  return new Promise((ok) => {
    server.listen(0, '127.0.0.1', () => {
      const a = server.address();
      ok({ server, url: `tcp://127.0.0.1:${String(typeof a === 'object' && a ? a.port : 0)}` });
    });
  });
}

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
let clamd: { server: Server; url: string };
const cartella = mkdtempSync(join(tmpdir(), 'antivirus-'));
const archivio = archivioWorker({ tipo: 'locale', cartella });
const ctx = (): ContestoJob => ({
  id: randomUUID(),
  ripetizione: 0,
  db: conn.db,
  log: () => undefined,
  accoda: () => Promise.resolve(null),
});

beforeAll(async () => {
  conn = creaDb(url, { max: 2 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  clamd = await clamdFinto();
});
afterAll(async () => {
  clamd.server.close();
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  rmSync(cartella, { recursive: true, force: true });
});

async function fileDaScansionare(tenantId: string, contenuto: Buffer) {
  const id = randomUUID();
  const chiave = `t/${tenantId}/${id}`;
  await archivio.scrivi(chiave, contenuto, 'application/pdf');
  const utente = randomUUID();
  await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'U')`;
  await admin`insert into file (id, tenant_id, funzionalita, chiave_storage, nome_originale, mime,
      dimensione, sha256, stato, stato_scansione, caricato_da, caricato_il)
    values (${id}, ${tenantId}, 'documenti', ${chiave}, 'allegato.pdf', 'application/pdf',
      ${contenuto.length}, ${'0'.repeat(64)}, 'caricato', 'in_attesa', ${utente}, now())`;
  return id;
}

describe('antivirus (clamd)', () => {
  it('il client riconosce un file pulito e il file di test EICAR', async () => {
    const scansiona = scansioneClamd(clamd.url);
    expect(await scansiona(Buffer.from('%PDF-1.7 documento'))).toEqual({ esito: 'pulito' });
    // Anche oltre un blocco INSTREAM (64 KiB).
    const grande = Buffer.concat([Buffer.alloc(200_000, 1), EICAR]);
    expect(await scansiona(grande)).toEqual({ esito: 'infetto', firma: 'Eicar-Test-Signature' });
    await expect(scansioneClamd('tcp://127.0.0.1:1')(Buffer.from('x'))).rejects.toThrow();
  });

  it('job: pulito resta scaricabile; EICAR ⇒ infetto, audit e avviso agli amministratori', async () => {
    const tenantId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    const pulito = await fileDaScansionare(tenantId, Buffer.from('%PDF-1.7 ok'));
    const infetto = await fileDaScansionare(tenantId, EICAR);
    const job = jobScansioneFile({ scansiona: scansioneClamd(clamd.url), archivio });
    await job.esegui({ tenantId, fileId: pulito }, ctx());
    await job.esegui({ tenantId, fileId: infetto }, ctx());

    const stati = await admin<{ id: string; stato_scansione: string }[]>`
      select id, stato_scansione from file where tenant_id = ${tenantId}`;
    expect(Object.fromEntries(stati.map((s) => [s.id, s.stato_scansione]))).toEqual({
      [pulito]: 'pulito',
      [infetto]: 'infetto',
    });
    const audit = await admin<{ entita_id: string; dopo: { statoScansione: string } }[]>`
      select entita_id, dopo from audit_log
      where tenant_id = ${tenantId} and azione = 'scansione_antivirus' order by entita_id`;
    expect(audit.map((a) => [a.entita_id, a.dopo.statoScansione]).sort()).toEqual(
      [
        [pulito, 'pulito'],
        [infetto, 'infetto'],
      ].sort(),
    );
    const avvisi = await admin<
      { evento: string; titolo: string; destinatari: { ruoli: string[] } }[]
    >`
      select evento, titolo, destinatari from notifica_outbox where tenant_id = ${tenantId}`;
    expect(avvisi).toEqual([
      {
        evento: 'file.infetto',
        titolo: 'File bloccato dall’antivirus: allegato.pdf',
        destinatari: expect.objectContaining({ ruoli: ['admin'] }) as unknown,
      },
    ]);

    // Una seconda esecuzione (ripetizione del job) non cambia nulla.
    await job.esegui({ tenantId, fileId: infetto }, ctx());
    expect((await admin`select 1 from notifica_outbox where tenant_id = ${tenantId}`).length).toBe(
      1,
    );
  });

  it('clamd non raggiungibile: il job fallisce (si ripeterà) e il file resta in attesa', async () => {
    const tenantId = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Bar')`;
    const id = await fileDaScansionare(tenantId, Buffer.from('%PDF-1.7'));
    const job = jobScansioneFile({ scansiona: scansioneClamd('tcp://127.0.0.1:1'), archivio });
    await expect(job.esegui({ tenantId, fileId: id }, ctx())).rejects.toThrow();
    const [r] = await admin<
      { s: string }[]
    >`select stato_scansione as s from file where id = ${id}`;
    expect(r?.s).toBe('in_attesa');
  });
});
