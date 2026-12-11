/** Organigramma (F-227) su PostgreSQL reale: addetti attivi, nomine in carica, ruoli, sedi visibili. */
import { randomUUID } from 'node:crypto';
import { creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema } from './coda.js';
import { datiOrganigramma } from './export-organigramma.js';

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

describe('organigramma', () => {
  it('responsabili in carica, addetti attivi per sede e mansione, ruolo dei membri attivi', async () => {
    const tenantId = randomUUID();
    const [cucina, bar] = [randomUUID(), randomUUID()];
    const [uAnna, uMarco, uEx] = [randomUUID(), randomUUID(), randomUUID()];
    const [anna, marco, luca, eva, piero, vecchio] = [
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
      randomUUID(),
    ];
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    await admin`insert into sede (id, tenant_id, nome) values (${cucina}, ${tenantId}, 'Cucina'), (${bar}, ${tenantId}, 'Bar')`;
    for (const u of [uAnna, uMarco, uEx])
      await admin`insert into utente (id, email) values (${u}, ${`${u}@esempio.test`})`;
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato) values
      (${uAnna}, ${tenantId}, 'admin', 'attivo'),
      (${uMarco}, ${tenantId}, 'dipendente', 'attivo'),
      (${uEx}, ${tenantId}, 'dipendente', 'revocato')`;
    await admin`insert into addetto (id, tenant_id, utente_id, nome, cognome, mansione, attivo, data_cessazione) values
      (${anna}, ${tenantId}, ${uAnna}, 'Anna', 'Rossi', 'Titolare', true, null),
      (${marco}, ${tenantId}, ${uMarco}, 'Marco', 'Bianchi', 'Cuoco', true, null),
      (${luca}, ${tenantId}, ${uEx}, 'Luca', 'Verdi', 'Cuoco', true, null),
      (${eva}, ${tenantId}, null, 'Eva', 'Neri', null, true, null),
      (${piero}, ${tenantId}, null, 'Piero', 'Gialli', 'Barista', true, '2026-12-01'),
      (${vecchio}, ${tenantId}, null, 'Ugo', 'Blu', 'Cuoco', false, null)`;
    await admin`insert into addetto_sede (tenant_id, addetto_id, sede_id) values
      (${tenantId}, ${marco}, ${cucina}), (${tenantId}, ${luca}, ${cucina}),
      (${tenantId}, ${piero}, ${bar}), (${tenantId}, ${vecchio}, ${cucina})`;
    await admin`insert into responsabile_haccp (tenant_id, sede_id, addetto_id, dal, al) values
      (${tenantId}, null, ${eva}, '2025-01-01', '2025-12-31'),
      (${tenantId}, null, ${anna}, '2026-01-01', null),
      (${tenantId}, ${cucina}, ${marco}, '2026-03-01', null),
      (${tenantId}, ${bar}, ${piero}, '2027-01-01', null)`;
    const adesso = new Date('2026-12-11T10:00:00Z');
    const tutte = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiOrganigramma(tx, { sedi: null }, adesso),
    );
    expect(tutte).toEqual({
      data: '2026-12-11',
      responsabileAziendale: {
        nome: 'Anna Rossi',
        mansione: 'Titolare',
        ruolo: 'Amministratore',
        dal: '2026-01-01',
      },
      sedi: [
        { nome: 'Bar', responsabile: null, gruppi: [] },
        {
          nome: 'Cucina',
          responsabile: {
            nome: 'Marco Bianchi',
            mansione: 'Cuoco',
            ruolo: 'Dipendente',
            dal: '2026-03-01',
          },
          gruppi: [
            {
              mansione: 'Cuoco',
              addetti: [
                { nome: 'Marco Bianchi', mansione: 'Cuoco', ruolo: 'Dipendente' },
                { nome: 'Luca Verdi', mansione: 'Cuoco', ruolo: null },
              ],
            },
          ],
        },
      ],
      senzaSede: [
        {
          mansione: 'Titolare',
          addetti: [{ nome: 'Anna Rossi', mansione: 'Titolare', ruolo: 'Amministratore' }],
        },
        { mansione: null, addetti: [{ nome: 'Eva Neri', mansione: null, ruolo: null }] },
      ],
    });
    const soloBar = await withTenant(conn.db, contestoSistema(tenantId), (tx) =>
      datiOrganigramma(tx, { sedi: [bar] }, adesso),
    );
    expect(soloBar.sedi.map((s) => s.nome)).toEqual(['Bar']);
    expect(soloBar.responsabileAziendale?.nome).toBe('Anna Rossi');
  });
});
