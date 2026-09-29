/** Email all'operatore piattaforma per gli allarmi di integrità dell'audit (F-128). */
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audit, creaDb, withTenant, type ConnessioneDb, type ContestoTenant } from '@haccp/db';
import { createTransport } from 'nodemailer';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { archivioSuFile, catenaTenant } from './archivio-ancore.js';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobEmail } from './email/invio.js';
import { componiEmail } from './email/modelli.js';
import { avvisaOperatore, jobVerificaAudit, NOME_VERIFICA_AUDIT_TENANT } from './verifica-audit.js';
import { avviaWorker, type Worker } from './worker.js';

const OPERATORE = 'operatore@esempio.it';

describe('modello allarme_audit', () => {
  it('riporta catena, tipo e progressivo, senza link né dati personali', () => {
    const catena = catenaTenant(randomUUID());
    const e = componiEmail(
      'allarme_audit',
      { tipo: 'ancora_discordante', catena, progressivo: '42' },
      'https://app.esempio.it',
    );
    expect(e.oggetto).toContain('Allarme integrità audit');
    expect(e.oggetto).toContain(catena);
    expect(e.testo).toContain('progressivo 42');
    expect(e.testo).toContain('fuori dal database');
    expect(e.html).not.toContain('href=');
    expect(`${e.oggetto}${e.testo}`).not.toMatch(/@|certificat|garantit/i);
  });

  it('rifiuta parametri non previsti', () => {
    const base = { tipo: 'catena_rotta', catena: 'accessi', progressivo: '1' };
    expect(() =>
      componiEmail('allarme_audit', { ...base, tipo: 'altro' }, 'https://x.it'),
    ).toThrow();
    expect(() =>
      componiEmail('allarme_audit', { ...base, catena: 'mario@x.it' }, 'https://x.it'),
    ).toThrow();
    expect(() =>
      componiEmail('allarme_audit', { ...base, progressivo: '0' }, 'https://x.it'),
    ).toThrow();
    expect(() => componiEmail('allarme_audit', { ...base, nota: 'x' }, 'https://x.it')).toThrow();
  });
});

const { url, urlAdmin } = inject('dbTest');

interface Inviata {
  to: { address: string }[];
  subject: string;
  text: string;
}

let conn: ConnessioneDb;
let admin: postgres.Sql;
let cartella: string;
let worker: Worker;
let perTenant: DefinizioneJob;
const inviate: Inviata[] = [];
const log: { messaggio: string; dati?: Record<string, unknown> }[] = [];
let adesso = new Date('2026-09-28T02:15:00Z');

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  cartella = await mkdtemp(join(tmpdir(), 'haccp-allarmi-'));
  const json = createTransport({ jsonTransport: true });
  const email = jobEmail({
    mittente: 'Registri HACCP <noreply@esempio.it>',
    urlBase: 'https://app.esempio.it',
    operatore: OPERATORE,
    trasporto: {
      sendMail: async (m) => {
        const info = await json.sendMail(m);
        inviate.push(JSON.parse(String(info.message)) as Inviata);
        return info;
      },
    },
  });
  const jobs = jobVerificaAudit({
    archivio: archivioSuFile(cartella),
    avvisa: avvisaOperatore(email, () => adesso),
  });
  const trovato = jobs.find((j) => j.nome === NOME_VERIFICA_AUDIT_TENANT);
  if (!trovato) throw new Error('job per tenant mancante');
  perTenant = trovato;
  worker = await avviaWorker({
    url,
    db: conn.db,
    jobs: [email as DefinizioneJob],
    pollingSecondi: 0.5,
    log: (_, messaggio, dati) => log.push({ messaggio, ...(dati ? { dati } : {}) }),
  });
});

afterAll(async () => {
  await worker.ferma();
  await conn.chiudi();
  await admin.end({ timeout: 5 });
  await rm(cartella, { recursive: true, force: true });
});

/** Esegue la verifica di un tenant; gli avvisi accodano davvero l'email tramite il worker. */
async function verifica(tenantId: string): Promise<void> {
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: (_, messaggio, dati) => log.push({ messaggio, ...(dati ? { dati } : {}) }),
    accoda: (def, dati, o) => worker.accoda(def, dati, o),
  };
  await perTenant.esegui({ tenantId }, ctx);
}

async function tenantConAudit(righe: number): Promise<string> {
  const tenantId = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Allarmi srl')`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  const ctx: ContestoTenant = { tenantId, userId: utente, sedi: '*' };
  for (let i = 0; i < righe; i++) {
    await withTenant(conn.db, ctx, (tx) =>
      audit(tx, ctx, { azione: 'modifica', entitaTipo: 'prova', dopo: { i } }),
    );
  }
  return tenantId;
}

const perCatena = (tenantId: string) =>
  inviate.filter((m) => m.subject.includes(catenaTenant(tenantId)));

async function attendi(condizione: () => boolean, ms = 20_000): Promise<void> {
  const fine = Date.now() + ms;
  while (!condizione()) {
    if (Date.now() > fine) throw new Error('condizione non raggiunta in tempo');
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe("allarme all'operatore", () => {
  it('catena integra ⇒ nessuna email', async () => {
    const t = await tenantConAudit(2);
    await verifica(t);
    await new Promise((r) => setTimeout(r, 1500));
    expect(perCatena(t)).toEqual([]);
  });

  it('catena manomessa ⇒ una sola email per settimana, poi di nuovo la settimana dopo', async () => {
    const t = await tenantConAudit(3);
    await admin.begin(async (s) => {
      await s`set local session_replication_role = replica`;
      await s`update audit_log set dopo = '{"i": 7}' where tenant_id = ${t} and progressivo = 2`;
    });

    await verifica(t);
    await verifica(t);
    await attendi(() => perCatena(t).length === 1);
    await new Promise((r) => setTimeout(r, 1500));
    const [m] = perCatena(t);
    expect(perCatena(t)).toHaveLength(1);
    expect(m?.to).toEqual([expect.objectContaining({ address: OPERATORE })]);
    expect(m?.text).toContain('progressivo 2');
    expect(log.some((l) => l.messaggio === 'ALLARME integrità audit')).toBe(true);

    adesso = new Date(adesso.getTime() + 7 * 86_400_000);
    await verifica(t);
    await attendi(() => perCatena(t).length === 2);
  });

  it('operatore non configurato ⇒ nessun invio e log di errore', async () => {
    const senza = jobEmail({
      mittente: 'x <x@esempio.it>',
      urlBase: 'https://app.esempio.it',
      trasporto: { sendMail: () => Promise.reject(new Error('non deve inviare')) },
    });
    const righe: string[] = [];
    await senza.esegui(
      {
        modello: 'allarme_audit',
        destinatario: { tipo: 'operatore' },
        parametri: { tipo: 'catena_rotta', catena: 'accessi', progressivo: '1' },
      },
      {
        id: randomUUID(),
        ripetizione: 0,
        db: conn.db,
        log: (livello, messaggio) => righe.push(`${livello}: ${messaggio}`),
        accoda: () => Promise.resolve(null),
      },
    );
    expect(righe).toEqual([expect.stringMatching(/^errore: email non inviata/)]);
  });
});
