/** PDF del verbale di visita (F-436) su PostgreSQL reale: rilievi con NC e azioni numerate. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiVerbale } from './export-verbale.js';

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

describe('PDF del verbale di visita', () => {
  it('sede, autori, rilievi con il codice della NC, azioni con il numero del rilievo', async () => {
    const tenantId = randomUUID();
    const sede = randomUUID();
    const utente = randomUUID();
    const verbale = randomUUID();
    const nc = randomUUID();
    const [r1, r2] = [randomUUID(), randomUUID()];
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${sede}, ${tenantId}, 'Via Roma 1')`;
    await admin`insert into utente (id, email, nome) values (${utente}, ${`${utente}@esempio.test`}, 'Carla')`;
    await admin`insert into non_conformita (id, tenant_id, sede_id, codice, origine, titolo, rilevata_il, rilevata_da)
      values (${nc}, ${tenantId}, ${sede}, 'NC-2026-0001', 'manuale', 'Guarnizione', now(), ${utente})`;
    const rilievi = [
      { id: r1, testo: 'Guarnizione rovinata', apriNc: true, ncId: nc },
      { id: r2, testo: 'Etichette', apriNc: false, ncId: null },
    ];
    const azioni = [
      {
        id: randomUUID(),
        descrizione: 'Rifare le etichette',
        responsabile: 'Cuoco',
        scadenza: '2027-01-05',
        rilievoId: r2,
        fattaIl: '2027-01-04',
      },
      {
        id: randomUUID(),
        descrizione: 'Formazione',
        responsabile: 'Titolare',
        scadenza: '2027-02-01',
        rilievoId: null,
        fattaIl: null,
      },
    ];
    await admin`insert into verbale_visita (id, tenant_id, sede_id, data_visita, presenti, rilievi, azioni,
        stato, redatto_da, chiuso_il, chiuso_da)
      values (${verbale}, ${tenantId}, ${sede}, '2026-12-20', 'Titolare', ${admin.json(rilievi)},
        ${admin.json(azioni)}, 'chiuso', ${utente}, '2026-12-20T10:00:00Z', ${utente})`;
    const d = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiVerbale(tx, sede, verbale),
    );
    expect(d).toMatchObject({
      sede: 'Via Roma 1',
      dataVisita: '2026-12-20',
      stato: 'chiuso',
      redattoDa: 'Carla',
      chiusoDa: 'Carla',
      presenti: 'Titolare',
    });
    expect(d.rilievi).toEqual([
      { numero: 1, testo: 'Guarnizione rovinata', nc: 'NC-2026-0001' },
      { numero: 2, testo: 'Etichette', nc: null },
    ]);
    expect(d.azioni.map((a) => [a.descrizione, a.rilievo, a.fattaIl])).toEqual([
      ['Rifare le etichette', 2, '2027-01-04'],
      ['Formazione', null, null],
    ]);
    // Un verbale di un'altra sede non si stampa.
    await expect(
      withTenant(conn.db, contestoSistema(tenantId), (tx) =>
        datiVerbale(tx, randomUUID(), verbale),
      ),
    ).rejects.toThrow('verbale di visita non trovato');
  });
});
