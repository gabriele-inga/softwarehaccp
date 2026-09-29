/** Verifica settimanale e ancoraggio esterno delle catene di audit (F-123), su PostgreSQL reale. */
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  audit,
  auditAccesso,
  creaDb,
  verificaCatenaAudit,
  withTenant,
  type ConnessioneDb,
  type ContestoTenant,
} from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { archivioSuFile, catenaTenant, type ArchivioAncore } from './archivio-ancore.js';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import {
  CRON_VERIFICA_AUDIT,
  jobVerificaAudit,
  NOME_VERIFICA_AUDIT,
  NOME_VERIFICA_AUDIT_ACCESSI,
  NOME_VERIFICA_AUDIT_TENANT,
  type AvvisoIntegrita,
} from './verifica-audit.js';
import { avviaWorker } from './worker.js';

const { url, urlAdmin } = inject('dbTest');

let conn: ConnessioneDb;
let admin: postgres.Sql;
let cartella: string;
let archivio: ArchivioAncore;
const avvisi: AvvisoIntegrita[] = [];
let jobs: DefinizioneJob[];

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  cartella = await mkdtemp(join(tmpdir(), 'haccp-ancore-'));
  archivio = archivioSuFile(cartella);
  jobs = jobVerificaAudit({
    archivio,
    avvisa: (a) => {
      avvisi.push(a);
      return Promise.resolve();
    },
  });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  await rm(cartella, { recursive: true, force: true });
});

function job(nome: string): DefinizioneJob {
  const j = jobs.find((x) => x.nome === nome);
  if (!j) throw new Error(`job ${nome} non trovato`);
  return j;
}

/** Esegue il gestore direttamente, senza passare dalla coda. */
async function esegui(nome: string, dati: unknown): Promise<void> {
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.reject(new Error('non previsto')),
  };
  await job(nome).esegui(dati, ctx);
}

async function nuovoTenant(): Promise<{ tenantId: string; ctx: ContestoTenant }> {
  const tenantId = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Ancore srl')`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  return { tenantId, ctx: { tenantId, userId: utente, sedi: '*' } };
}

async function scrivi(ctx: ContestoTenant, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    await withTenant(conn.db, ctx, (tx) =>
      audit(tx, ctx, { azione: 'modifica', entitaTipo: 'prova', dopo: { i } }),
    );
  }
}

/** Riscrittura "coerente" da superutente: altera una riga e ricalcola hash, catena e testa. */
async function riscriviCatenaTenant(tenantId: string): Promise<void> {
  await admin.begin(async (s) => {
    await s`set local session_replication_role = replica`;
    await s`update audit_log set dopo = '{"i": 999}' where tenant_id = ${tenantId} and progressivo = 1`;
    await s.unsafe(`
      DO $$ DECLARE r audit_log; prec text := NULL; BEGIN
        FOR r IN SELECT * FROM audit_log WHERE tenant_id = '${tenantId}' ORDER BY progressivo LOOP
          r.hash_prec := prec; r.hash := audit_hash(r);
          UPDATE audit_log SET hash_prec = r.hash_prec, hash = r.hash WHERE id = r.id;
          prec := r.hash;
        END LOOP;
        UPDATE audit_catena SET hash = prec WHERE tenant_id = '${tenantId}';
      END $$`);
  });
}

describe('archivioSuFile', () => {
  it("restituisce l'ultima ancora salvata e rifiuta nomi di catena non validi", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'haccp-ancore-unit-'));
    try {
      const a = archivioSuFile(dir);
      expect(await a.ultima('accessi')).toBeNull();
      const base = { catena: 'accessi', il: new Date().toISOString() };
      await a.salva({ ...base, progressivo: 1, hash: 'a'.repeat(64) });
      await a.salva({ ...base, progressivo: 2, hash: 'b'.repeat(64) });
      expect(await a.ultima('accessi')).toMatchObject({ progressivo: 2, hash: 'b'.repeat(64) });
      expect((await readFile(join(dir, 'accessi.jsonl'), 'utf8')).trim().split('\n')).toHaveLength(
        2,
      );
      await expect(a.ultima('../etc/passwd')).rejects.toThrow();
      await expect(
        a.salva({ ...base, catena: 'tenant-../../x', progressivo: 1, hash: 'a'.repeat(64) }),
      ).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('verifica settimanale delle catene dei tenant', () => {
  it('registra fan-out, job per tenant e job degli accessi con cron settimanale', () => {
    expect(jobs.map((j) => j.nome)).toEqual([
      NOME_VERIFICA_AUDIT,
      NOME_VERIFICA_AUDIT_TENANT,
      NOME_VERIFICA_AUDIT_ACCESSI,
    ]);
    expect(job(NOME_VERIFICA_AUDIT).ricorrenza?.cron).toBe(CRON_VERIFICA_AUDIT);
    expect(job(NOME_VERIFICA_AUDIT_ACCESSI).ricorrenza?.cron).toBe(CRON_VERIFICA_AUDIT);
  });

  it('catena integra ⇒ nessun avviso e testa ancorata, poi aggiornata', async () => {
    avvisi.length = 0;
    const t = await nuovoTenant();
    await scrivi(t.ctx, 3);
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    const prima = await archivio.ultima(catenaTenant(t.tenantId));
    expect(prima).toMatchObject({ catena: catenaTenant(t.tenantId), progressivo: 3 });

    await scrivi(t.ctx, 2);
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    expect(await archivio.ultima(catenaTenant(t.tenantId))).toMatchObject({ progressivo: 5 });
    expect(avvisi).toEqual([]);
  });

  it('catena vuota ⇒ nessuna ancora e nessun avviso', async () => {
    avvisi.length = 0;
    const t = await nuovoTenant();
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    expect(await archivio.ultima(catenaTenant(t.tenantId))).toBeNull();
    expect(avvisi).toEqual([]);
  });

  it('catena manomessa ⇒ avviso, e la testa non viene riancorata', async () => {
    avvisi.length = 0;
    const t = await nuovoTenant();
    await scrivi(t.ctx, 3);
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    await admin.begin(async (s) => {
      await s`set local session_replication_role = replica`;
      await s`update audit_log set dopo = '{"i": 42}' where tenant_id = ${t.tenantId} and progressivo = 2`;
    });

    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    expect(avvisi).toContainEqual({
      tipo: 'catena_rotta',
      catena: catenaTenant(t.tenantId),
      primoAnelloRotto: 2,
      motivo: 'riga_alterata',
    });
    expect(await archivio.ultima(catenaTenant(t.tenantId))).toMatchObject({ progressivo: 3 });
  });

  it("riscrittura coerente dell'intera catena ⇒ la verifica interna passa ma l'ancora la rileva", async () => {
    avvisi.length = 0;
    const t = await nuovoTenant();
    await scrivi(t.ctx, 3);
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    const ancora = await archivio.ultima(catenaTenant(t.tenantId));

    await riscriviCatenaTenant(t.tenantId);
    expect(await verificaCatenaAudit(conn.db, t.ctx)).toEqual({ valida: true, righe: 3 });

    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    expect(avvisi).toHaveLength(1);
    expect(avvisi[0]).toMatchObject({
      tipo: 'ancora_discordante',
      catena: catenaTenant(t.tenantId),
      progressivo: 3,
      hashAncorato: ancora?.hash,
    });
    expect(avvisi[0]).not.toMatchObject({ hashAttuale: ancora?.hash });
    // L'allarme si ripete finché l'ancora buona resta il riferimento.
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    expect(avvisi).toHaveLength(2);
    expect(await archivio.ultima(catenaTenant(t.tenantId))).toEqual(ancora);
  });

  it('catena troncata e ricominciata ⇒ ancora discordante (progressivo non più presente)', async () => {
    avvisi.length = 0;
    const t = await nuovoTenant();
    await scrivi(t.ctx, 3);
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    await admin.begin(async (s) => {
      await s`set local session_replication_role = replica`;
      await s`delete from audit_log where tenant_id = ${t.tenantId}`;
      await s`delete from audit_catena where tenant_id = ${t.tenantId}`;
    });
    await esegui(NOME_VERIFICA_AUDIT_TENANT, { tenantId: t.tenantId });
    expect(avvisi).toEqual([
      expect.objectContaining({ tipo: 'ancora_discordante', progressivo: 3, hashAttuale: null }),
    ]);
  });

  it('dal worker: il fan-out settimanale ancora le catene dei tenant', async () => {
    const t = await nuovoTenant();
    await scrivi(t.ctx, 2);
    const worker = await avviaWorker({
      url,
      db: conn.db,
      jobs,
      pollingSecondi: 0.5,
      log: () => undefined,
    });
    try {
      await worker.accoda(job(NOME_VERIFICA_AUDIT) as DefinizioneJob<Record<string, never>>, {});
      const fine = Date.now() + 20_000;
      while (!(await archivio.ultima(catenaTenant(t.tenantId)))) {
        if (Date.now() > fine) throw new Error('ancora non salvata in tempo');
        await new Promise((r) => setTimeout(r, 200));
      }
    } finally {
      await worker.ferma();
    }
    expect(await archivio.ultima(catenaTenant(t.tenantId))).toMatchObject({ progressivo: 2 });
  });
});

describe('verifica settimanale della catena degli accessi', () => {
  it('ancora la testa e rileva una riscrittura coerente della catena di piattaforma', async () => {
    avvisi.length = 0;
    const utente = randomUUID();
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    await auditAccesso(conn.db, { azione: 'login', utenteId: utente });
    await auditAccesso(conn.db, { azione: 'logout', utenteId: utente });

    await esegui(NOME_VERIFICA_AUDIT_ACCESSI, {});
    const ancora = await archivio.ultima('accessi');
    expect(ancora?.progressivo).toBeGreaterThanOrEqual(2);
    expect(avvisi).toEqual([]);

    await admin.begin(async (s) => {
      await s`set local session_replication_role = replica`;
      await s`update audit_accessi set ip = '10.0.0.99' where progressivo = 1`;
      await s.unsafe(`
        DO $$ DECLARE r audit_accessi; prec text := NULL; BEGIN
          FOR r IN SELECT * FROM audit_accessi ORDER BY progressivo LOOP
            r.hash_prec := prec; r.hash := audit_accessi_hash(r);
            UPDATE audit_accessi SET hash_prec = r.hash_prec, hash = r.hash WHERE id = r.id;
            prec := r.hash;
          END LOOP;
          UPDATE audit_accessi_testa SET hash = prec;
        END $$`);
    });

    await esegui(NOME_VERIFICA_AUDIT_ACCESSI, {});
    expect(avvisi).toEqual([
      expect.objectContaining({
        tipo: 'ancora_discordante',
        catena: 'accessi',
        progressivo: ancora?.progressivo,
      }),
    ]);
  });
});
