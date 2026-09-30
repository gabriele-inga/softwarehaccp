/** Anagrafica azienda (F-017) su PostgreSQL reale con `app_user`. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { membershipAttive } from './accessi.js';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaAzienda, leggiAzienda, modificaAzienda } from './azienda.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
let conn: ConnessioneDb;
const UTENTE = randomUUID();

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into utente (id, email) values (${UTENTE}, ${`${UTENTE}@esempio.test`})`;
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

const ctx = (tenantId: string): ContestoTenant => ({ tenantId, userId: UTENTE, sedi: '*' });
const campi = {
  ragioneSociale: 'Trattoria',
  piva: null,
  codiceFiscale: null,
  tipologiaAttivita: null,
};

describe('azienda', () => {
  it('creazione con il creatore Amministratore; visibile solo nel proprio contesto', async () => {
    const id = randomUUID();
    const riga = await withTenant(conn.db, ctx(id), (tx) => creaAzienda(tx, id, UTENTE, campi));
    expect(riga).toMatchObject({
      id,
      ragioneSociale: 'Trattoria',
      stato: 'prova',
      logoFileId: null,
    });
    const [m] = await admin<{ ruolo: string; stato: string; tutte_le_sedi: boolean }[]>`
      select ruolo, stato, tutte_le_sedi from membership where tenant_id = ${id}`;
    expect(m).toEqual({ ruolo: 'admin', stato: 'attivo', tutte_le_sedi: true });

    const altro = randomUUID();
    await withTenant(conn.db, ctx(altro), (tx) => creaAzienda(tx, altro, UTENTE, campi));
    expect(await withTenant(conn.db, ctx(altro), (tx) => leggiAzienda(tx, id))).toBeNull();
    expect(
      await withTenant(conn.db, ctx(altro), (tx) =>
        modificaAzienda(tx, id, { piva: '01234567897' }),
      ),
    ).toBeNull();
  });

  it('non si crea un tenant con un id diverso da quello del contesto', async () => {
    await expect(
      withTenant(conn.db, ctx(randomUUID()), (tx) => creaAzienda(tx, randomUUID(), UTENTE, campi)),
    ).rejects.toThrow();
  });

  it('modifica con prima/dopo; il logo deve essere un file dello stesso tenant', async () => {
    const id = randomUUID();
    await withTenant(conn.db, ctx(id), (tx) => creaAzienda(tx, id, UTENTE, campi));
    const esito = await withTenant(conn.db, ctx(id), (tx) =>
      modificaAzienda(tx, id, { ragioneSociale: 'Trattoria da Esempio', piva: '01234567897' }),
    );
    expect(esito?.prima.ragioneSociale).toBe('Trattoria');
    expect(esito?.dopo).toMatchObject({
      ragioneSociale: 'Trattoria da Esempio',
      piva: '01234567897',
    });

    const altro = randomUUID();
    const fileAltro = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${altro}, 'Altro')`;
    await admin`insert into file (id, tenant_id, funzionalita, chiave_storage, nome_originale, mime,
      dimensione, sha256, stato, caricato_da) values (${fileAltro}, ${altro}, 'anagrafica',
      ${`t/${altro}/${fileAltro}`}, 'logo.png', 'image/png', 10, ${'a'.repeat(64)}, 'caricato', ${UTENTE})`;
    await expect(
      withTenant(conn.db, ctx(id), (tx) => modificaAzienda(tx, id, { logoFileId: fileAltro })),
    ).rejects.toThrow();
  });

  it('membershipAttive: ragione sociale e stato, niente aziende disdette né altrui (F-119)', async () => {
    const u = randomUUID();
    await admin`insert into utente (id, email) values (${u}, ${`${u}@esempio.test`})`;
    const a = randomUUID();
    const b = randomUUID();
    const c = randomUUID();
    for (const [id, nome] of [
      [a, 'Bar Aurora'],
      [b, 'Trattoria Disdetta'],
      [c, 'Altrui'],
    ] as const) {
      await withTenant(conn.db, { tenantId: id, userId: u, sedi: '*' }, (tx) =>
        creaAzienda(tx, id, id === c ? UTENTE : u, { ...campi, ragioneSociale: nome }),
      );
    }
    await admin`update tenant set stato = 'disdetto' where id = ${b}`;
    await admin`update tenant set stato = 'sospeso' where id = ${a}`;
    const elenco = await membershipAttive(conn.db, u);
    expect(elenco.map((m) => [m.ragioneSociale, m.statoTenant, m.ruolo])).toEqual([
      ['Bar Aurora', 'sospeso', 'admin'],
    ]);
  });
});
