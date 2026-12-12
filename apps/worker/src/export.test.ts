/** Esportazioni PDF (F-076) su PostgreSQL reale: Chromium vero se installato, errori e audit. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import { chromium } from 'playwright-core';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob } from './coda.js';
import { jobExport, TENTATIVI_EXPORT } from './export.js';
import { stampanteChromium } from './pdf.js';
import { archivioWorker } from './storage.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const cartella = mkdtempSync(join(tmpdir(), 'export-'));
const stampante = stampanteChromium(process.env['CHROMIUM_PATH']);

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await stampante.chiudi();
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  rmSync(cartella, { recursive: true, force: true });
});

const ctx = (ripetizione = 0): ContestoJob => ({
  id: randomUUID(),
  ripetizione,
  db: conn.db,
  log: () => undefined,
  accoda: () => Promise.resolve(null),
});

async function richiesta() {
  const tenantId = randomUUID();
  const utente = randomUUID();
  const exportId = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria da Esempio')`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  await admin`insert into export_job (id, tenant_id, richiesto_da, tipo) values (${exportId}, ${tenantId}, ${utente}, 'prova')`;
  return { tenantId, exportId };
}

const chromiumPresente = existsSync(process.env['CHROMIUM_PATH'] ?? chromium.executablePath());

describe('export-pdf', () => {
  it.skipIf(!chromiumPresente)(
    'genera il PDF di prova con Chromium, lo salva come file e scrive l’audit',
    async () => {
      const { tenantId, exportId } = await richiesta();
      const archivio = archivioWorker({ tipo: 'locale', cartella });
      await jobExport({ stampa: stampante.stampa, archivio }).esegui({ tenantId, exportId }, ctx());
      const [e] = await admin<
        { stato: string; file_id: string; impronta: string; scade_il: Date }[]
      >`
        select stato, file_id, impronta, scade_il from export_job where id = ${exportId}`;
      expect(e?.stato).toBe('completato');
      expect(e?.impronta).toMatch(/^[0-9a-f]{64}$/);
      expect((e?.scade_il.getTime() ?? 0) - Date.now()).toBeGreaterThan(6 * 86_400_000);
      const [f] = await admin<
        {
          chiave_storage: string;
          mime: string;
          stato: string;
          funzionalita: string;
          sha256: string;
        }[]
      >`
        select chiave_storage, mime, stato, funzionalita, sha256 from file where id = ${e?.file_id ?? ''}`;
      expect(f).toMatchObject({
        mime: 'application/pdf',
        stato: 'caricato',
        funzionalita: 'export',
      });
      const pdf = readFileSync(join(cartella, f?.chiave_storage ?? ''));
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      // Più pagine (60 righe di prova).
      expect((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length).toBeGreaterThan(
        1,
      );
      const voci = await admin<{ azione: string; attore: string }[]>`
        select azione, attore from audit_log where tenant_id = ${tenantId} and entita_id = ${exportId}`;
      expect(voci).toEqual([{ azione: 'export', attore: 'sistema' }]);
      // Una seconda esecuzione (ripetizione) di una richiesta completata non fa nulla.
      await jobExport({ stampa: stampante.stampa, archivio }).esegui({ tenantId, exportId }, ctx());
      expect(await admin`select 1 from file where tenant_id = ${tenantId}`).toHaveLength(1);
    },
    60_000,
  );

  it('errore di stampa: ritenta, all’ultimo tentativo la richiesta va in errore', async () => {
    const { tenantId, exportId } = await richiesta();
    const job = jobExport({
      stampa: () => Promise.reject(new Error('Chromium non disponibile')),
      archivio: archivioWorker({ tipo: 'locale', cartella }),
    });
    await expect(job.esegui({ tenantId, exportId }, ctx(0))).rejects.toThrow();
    const stato = async () =>
      (
        await admin<{ stato: string; errore: string | null }[]>`
        select stato, errore from export_job where id = ${exportId}`
      )[0];
    expect(await stato()).toEqual({ stato: 'in_corso', errore: null });
    await expect(job.esegui({ tenantId, exportId }, ctx(TENTATIVI_EXPORT - 1))).rejects.toThrow();
    expect(await stato()).toEqual({ stato: 'errore', errore: 'Chromium non disponibile' });
  });

  it('F-171: P.IVA e REA dell’azienda nell’intestazione, mai i dati personali del titolare', async () => {
    const { tenantId, exportId } = await richiesta();
    const [u] = await admin<
      { id: string }[]
    >`select richiesto_da as id from export_job where id = ${exportId}`;
    await admin`update tenant set piva = '12345678903' where id = ${tenantId}`;
    await admin`insert into dati_legali_azienda (tenant_id, numero_rea, camera_commercio, titolare_cognome, aggiornato_da)
      values (${tenantId}, '1234567', 'RM', 'Rossi', ${u?.id ?? ''})`;
    let intestazione = '';
    const job = jobExport({
      stampa: (d) => {
        intestazione = d.intestazione;
        return Promise.resolve(Buffer.from('%PDF-1.7'));
      },
      archivio: archivioWorker({ tipo: 'locale', cartella }),
    });
    await job.esegui({ tenantId, exportId }, ctx());
    expect(intestazione).toContain('P.IVA 12345678903 · REA RM 1234567');
    expect(intestazione).not.toContain('Rossi');
  });
});
