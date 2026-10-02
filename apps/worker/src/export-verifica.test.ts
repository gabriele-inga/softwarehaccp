/** Report dell'audit interno (F-098) su PostgreSQL reale: esiti per voce e NC aperte. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiVerifica } from './export-verifica.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

beforeAll(() => {
  conn = creaDb(url, { max: 2 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

describe('report audit interno', () => {
  it('voci con esito, note e codice della NC; voci non compilate', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const utente = randomUUID();
    const checklist = randomUUID();
    const verifica = randomUUID();
    const nc = randomUUID();
    const [v1, v2, v3] = [randomUUID(), randomUUID(), randomUUID()];
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'Via Roma 1')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Anna')`;
    const voci = [
      { id: v1, testo: 'Pavimenti puliti', sezione: 'Locali' },
      { id: v2, testo: 'Zanzariere integre', sezione: 'Locali' },
      { id: v3, testo: 'Registri compilati', sezione: null },
    ];
    await admin`insert into checklist_verifica (id, tenant_id, nome, voci)
      values (${checklist}, ${tenantId}, 'Igiene', ${admin.json(voci)})`;
    await admin`insert into non_conformita (id, tenant_id, sede_id, codice, origine, titolo, rilevata_il, rilevata_da)
      values (${nc}, ${tenantId}, ${sede}, 'NC-2026-0001', 'audit', 'Zanzariere', now(), ${utente})`;
    await admin`insert into verifica_interna (id, tenant_id, sede_id, checklist_id, titolo, voci,
        pianificata_il, stato, auditore, esiti, eseguita_il, completata_da, creato_da)
      values (${verifica}, ${tenantId}, ${sede}, ${checklist}, 'Igiene', ${admin.json(voci)},
        '2026-10-02', 'completata', 'Anna Rossi', ${admin.json({
          [v1]: { esito: 'conforme', note: null, ncId: null },
          [v2]: { esito: 'non_conforme', note: 'Rete strappata', ncId: nc },
        })}, '2026-10-02T08:00:00Z', ${utente}, ${utente})`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiVerifica(tx, sede, verifica),
    );
    expect(d).toMatchObject({ titolo: 'Igiene', stato: 'completato', completataDa: 'Anna' });
    expect(d.voci).toEqual([
      { sezione: 'Locali', testo: 'Pavimenti puliti', esito: 'conforme', note: null, nc: null },
      {
        sezione: 'Locali',
        testo: 'Zanzariere integre',
        esito: 'non conforme',
        note: 'Rete strappata',
        nc: 'NC-2026-0001',
      },
      { sezione: null, testo: 'Registri compilati', esito: null, note: null, nc: null },
    ]);
    await expect(
      withTenant(conn.db, contestoSistema(tenantId), (tx) =>
        datiVerifica(tx, randomUUID(), verifica),
      ),
    ).rejects.toThrow();
  });
});
