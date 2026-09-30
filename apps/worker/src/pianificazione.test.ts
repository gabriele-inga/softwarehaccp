/** Job di pianificazione (F-029) su PostgreSQL reale: mancati, orizzonte, isolamento tenant. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { jobPianificazione, NOME_PIANIFICAZIONE_TENANT } from './pianificazione.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;
const A = randomUUID();
const B = randomUUID();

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

// Frequenza di prova: valori qualsiasi, non indicazioni HACCP.
const FREQUENZA = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['08:00', '16:00'],
  finestraMinuti: 60,
};

async function puntoConfigurato(tenantId: string): Promise<string> {
  const sede = randomUUID();
  const modello = randomUUID();
  const punto = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
  await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'S')`;
  await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${modello}, ${tenantId}, 'temperatura', 'M')`;
  await admin`insert into modello_registro_versione (tenant_id, modello_id, versione, campi) values (${tenantId}, ${modello}, 1, '[]')`;
  await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, nome, frequenza, configurato)
    values (${punto}, ${tenantId}, ${sede}, ${modello}, 'P', ${admin.json(FREQUENZA)}, true)`;
  return punto;
}

function esegui(adesso: Date, tenantId: string) {
  const perTenant = jobPianificazione(() => adesso).find(
    (j) => j.nome === NOME_PIANIFICAZIONE_TENANT,
  ) as DefinizioneJob<{
    tenantId: string;
  }>;
  const righe: unknown[] = [];
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: (_l, _m, dati) => righe.push(dati),
    accoda: () => Promise.resolve(null),
  };
  return perTenant.esegui({ tenantId }, ctx).then(() => righe);
}

const stati = async (punto: string) =>
  admin<{ stato: string; n: number }[]>`
    select stato, count(*)::int as n from controllo_atteso where punto_controllo_id = ${punto} group by stato order by stato`;

describe('job di pianificazione', () => {
  it('genera l’orizzonte, chiude i mancati con audit di sistema, solo nel proprio tenant', async () => {
    const puntoA = await puntoConfigurato(A);
    const puntoB = await puntoConfigurato(B);
    const lunedi = new Date('2026-01-12T05:00:00Z');
    await esegui(lunedi, A);
    expect(await stati(puntoA)).toEqual([{ stato: 'atteso', n: 14 }]);
    expect(await stati(puntoB)).toEqual([]);
    // Idempotente.
    await esegui(lunedi, A);
    expect(await stati(puntoA)).toEqual([{ stato: 'atteso', n: 14 }]);

    // Il giorno dopo alle 10: chiuse le finestre di lunedì 08:00, 16:00 e martedì 08:00;
    // l'orizzonte avanza di un giorno e aggiunge le 3 finestre fino a martedì prossimo alle 10.
    const log = await esegui(new Date('2026-01-13T10:00:00Z'), A);
    expect(log).toEqual([expect.objectContaining({ tenantId: A, mancati: 3 })]);
    expect(await stati(puntoA)).toEqual([
      { stato: 'atteso', n: 14 },
      { stato: 'mancato', n: 3 },
    ]);
    const [voce] = await admin<{ attore: string; azione: string; dopo: unknown }[]>`
      select attore, azione, dopo from audit_log where tenant_id = ${A} and azione = 'segna_mancati'`;
    expect(voce).toEqual({ attore: 'sistema', azione: 'segna_mancati', dopo: { mancati: 3 } });
  });
});
