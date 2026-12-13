/** F-236: obbligo del codice via email per ruolo, sfide e blocco, su PostgreSQL reale con `app_user`. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import {
  aggiornaSfidaCodiceEmail,
  azzeraCodiceEmailErrato,
  bloccoCodiceEmail,
  creaSfidaCodiceEmail,
  eliminaSfidaCodiceEmail,
  leggiSfidaCodiceEmail,
  registraCodiceEmailErrato,
  sbloccaCodiceEmail,
  verificaEmailRichiesta,
  type SfidaCodiceEmail,
} from './codice-email.js';

const { url, urlAdmin } = inject('dbTest');

let admin: postgres.Sql;
let conn: ConnessioneDb;

beforeAll(() => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
});

afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function nuovoUtente(): Promise<string> {
  const id = randomUUID();
  await admin`insert into utente (id, email) values (${id}, ${`${id}@esempio.test`})`;
  return id;
}

async function nuovoTenant(ruoli: string[], stato = 'attivo'): Promise<string> {
  const id = randomUUID();
  await admin`insert into tenant (id, ragione_sociale, stato, ruoli_verifica_email)
    values (${id}, 'Trattoria', ${stato}, ${ruoli})`;
  return id;
}

async function membro(utenteId: string, tenantId: string, ruolo: string, stato = 'attivo') {
  await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
    values (${utenteId}, ${tenantId}, ${ruolo}, ${stato}, true)`;
}

describe('obbligo per ruolo', () => {
  it('vale il ruolo scelto dall’azienda; nessun ruolo di default', async () => {
    const u = await nuovoUtente();
    expect(await verificaEmailRichiesta(conn.db, u)).toBe(false);
    await membro(u, await nuovoTenant([]), 'admin');
    expect(await verificaEmailRichiesta(conn.db, u)).toBe(false);
    await membro(u, await nuovoTenant(['admin', 'consulente']), 'dipendente');
    expect(await verificaEmailRichiesta(conn.db, u)).toBe(false);
  });

  it('con più aziende vale la regola più severa', async () => {
    const u = await nuovoUtente();
    await membro(u, await nuovoTenant([]), 'consulente');
    await membro(u, await nuovoTenant(['consulente']), 'consulente');
    expect(await verificaEmailRichiesta(conn.db, u)).toBe(true);
  });

  it('contano solo membership attive in aziende non disdette', async () => {
    const u = await nuovoUtente();
    await membro(u, await nuovoTenant(['admin']), 'admin', 'revocato');
    await membro(u, await nuovoTenant(['admin'], 'disdetto'), 'admin');
    expect(await verificaEmailRichiesta(conn.db, u)).toBe(false);
    // L'impostazione di un'altra azienda (senza membership) non conta.
    const altro = await nuovoUtente();
    await membro(altro, await nuovoTenant(['dipendente']), 'dipendente');
    expect(await verificaEmailRichiesta(conn.db, u)).toBe(false);
    expect(await verificaEmailRichiesta(conn.db, altro)).toBe(true);
  });

  it('il DB rifiuta ruoli inesistenti', async () => {
    await expect(nuovoTenant(['admin', 'cuoco'])).rejects.toThrow(/tenant_ruoli_verifica_email/);
  });
});

const sfida = (utenteId: string, extra: Partial<SfidaCodiceEmail> = {}): SfidaCodiceEmail => ({
  utenteId,
  codiceHash: 'hash-del-codice',
  codiceScadeIl: Date.now() + 600_000,
  inviatoIl: Date.now(),
  invii: 1,
  tentativi: 0,
  ...extra,
});
const fra = (secondi: number) => new Date(Date.now() + secondi * 1000);

describe('sfide', () => {
  it('lettura, aggiornamento condizionato e uso singolo', async () => {
    const u = await nuovoUtente();
    const h = `h-${randomUUID()}`;
    await creaSfidaCodiceEmail(conn.db, h, sfida(u), fra(900));
    const letta = await leggiSfidaCodiceEmail(conn.db, h);
    expect(letta).toMatchObject({ utenteId: u, tentativi: 0, invii: 1 });
    if (!letta) throw new Error('sfida assente');

    expect(await aggiornaSfidaCodiceEmail(conn.db, h, letta, { ...letta, tentativi: 1 })).toBe(
      true,
    );
    // Seconda richiesta con la stessa lettura (concorrente): rifiutata.
    expect(await aggiornaSfidaCodiceEmail(conn.db, h, letta, { ...letta, tentativi: 1 })).toBe(
      false,
    );
    expect((await leggiSfidaCodiceEmail(conn.db, h))?.tentativi).toBe(1);

    expect(await eliminaSfidaCodiceEmail(conn.db, h)).toBe(true);
    expect(await eliminaSfidaCodiceEmail(conn.db, h)).toBe(false);
    expect(await leggiSfidaCodiceEmail(conn.db, h)).toBeNull();
  });

  it('una sfida scaduta non vale più', async () => {
    const u = await nuovoUtente();
    const h = `h-${randomUUID()}`;
    await creaSfidaCodiceEmail(conn.db, h, sfida(u), fra(-1));
    expect(await leggiSfidaCodiceEmail(conn.db, h)).toBeNull();
  });
});

describe('blocco per codici errati', () => {
  it('blocca al massimo nella finestra, si azzera e si sblocca', async () => {
    const u = await nuovoUtente();
    expect(await bloccoCodiceEmail(conn.db, u, 3)).toBeNull();
    expect(await registraCodiceEmailErrato(conn.db, u, 900)).toBe(1);
    expect(await registraCodiceEmailErrato(conn.db, u, 900)).toBe(2);
    expect(await bloccoCodiceEmail(conn.db, u, 3)).toBeNull();
    expect(await registraCodiceEmailErrato(conn.db, u, 900)).toBe(3);
    const fine = await bloccoCodiceEmail(conn.db, u, 3);
    expect(fine?.getTime()).toBeGreaterThan(Date.now());

    await azzeraCodiceEmailErrato(conn.db, u);
    expect(await bloccoCodiceEmail(conn.db, u, 3)).toBeNull();
    expect(await registraCodiceEmailErrato(conn.db, u, 900)).toBe(1);
  });

  it('i conteggi concorrenti non si perdono', async () => {
    const u = await nuovoUtente();
    await Promise.all(Array.from({ length: 6 }, () => registraCodiceEmailErrato(conn.db, u, 900)));
    expect(await registraCodiceEmailErrato(conn.db, u, 900)).toBe(7);
  });

  it('lo sblocco assistito annulla solo le sfide dell’utente', async () => {
    const u = await nuovoUtente();
    const altro = await nuovoUtente();
    const h1 = `h-${randomUUID()}`;
    const h2 = `h-${randomUUID()}`;
    await creaSfidaCodiceEmail(conn.db, h1, sfida(u), fra(900));
    await creaSfidaCodiceEmail(conn.db, h2, sfida(altro), fra(900));
    await registraCodiceEmailErrato(conn.db, u, 900);
    await registraCodiceEmailErrato(conn.db, altro, 900);

    expect(await sbloccaCodiceEmail(conn.db, 'nessuno@esempio.test')).toBeNull();
    expect(await sbloccaCodiceEmail(conn.db, `${u}@esempio.test`)).toEqual({
      utenteId: u,
      sfideAnnullate: 1,
    });
    expect(await leggiSfidaCodiceEmail(conn.db, h1)).toBeNull();
    expect(await leggiSfidaCodiceEmail(conn.db, h2)).not.toBeNull();
    expect(await bloccoCodiceEmail(conn.db, u, 1)).toBeNull();
    expect(await bloccoCodiceEmail(conn.db, altro, 1)).not.toBeNull();
  });
});
