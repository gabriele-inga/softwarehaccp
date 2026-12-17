/** Registrazioni (F-030) su PostgreSQL reale: immutabilità, hash, idempotenza, isolamento. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';
import {
  catenaVersioni,
  inserisciCorrezione,
  inserisciRegistrazione,
  leggiRegistrazione,
  oggiDellaSede,
} from './registrazioni.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
let conn: ConnessioneDb;
const A = randomUUID();
const B = randomUUID();
const S = randomUUID();
const S2 = randomUUID();
const U = randomUUID();
const M = randomUUID();
const P = randomUUID();
const ctx = (tenantId: string, sedi: ContestoTenant['sedi'] = '*'): ContestoTenant => ({
  tenantId,
  userId: U,
  sedi,
});

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A'), (${B}, 'B')`;
  await admin`insert into sede (id, tenant_id, nome) values (${S}, ${A}, 'S'), (${S2}, ${A}, 'S2')`;
  await admin`insert into utente (id, email) values (${U}, ${`${U}@esempio.test`})`;
  await admin`insert into modello_registro (id, tenant_id, tipo, nome) values (${M}, ${A}, 'temperatura', 'M')`;
  await admin`insert into punto_controllo (id, tenant_id, sede_id, modello_id, nome) values (${P}, ${A}, ${S}, ${M}, 'P')`;
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

const riga = (id = randomUUID()) => ({
  id,
  tenantId: A,
  sedeId: S,
  puntoControlloId: P,
  modelloId: M,
  modelloVersione: 1,
  eseguitaIl: new Date('2026-01-15T08:00:00Z'),
  eseguitaDa: U,
  valori: { temperatura: 3.5 },
  esito: 'conforme',
});

describe('registrazioni', () => {
  it('idempotente sull’id; hash del contenuto calcolato dal DB; orario di ricezione del server', async () => {
    const id = randomUUID();
    const prima = await withTenant(conn.db, ctx(A), (tx) => inserisciRegistrazione(tx, riga(id)));
    expect(prima.nuova).toBe(true);
    expect(prima.riga.hash).toMatch(/^[0-9a-f]{64}$/);
    const seconda = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciRegistrazione(tx, { ...riga(id), valori: { temperatura: 99 } }),
    );
    expect(seconda.nuova).toBe(false);
    expect(seconda.riga.valori).toEqual({ temperatura: 3.5 });
    const [verifica] = await admin<{ ok: boolean }[]>`
      select hash = encode(sha256(convert_to(registrazione_contenuto(r), 'UTF8')), 'hex') as ok
      from registrazione r where id = ${id}`;
    expect(verifica?.ok).toBe(true);
    expect(Math.abs(prima.riga.ricevutaIl.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it('immutabile anche per il superutente; non conforme senza azione correttiva rifiutata', async () => {
    const { riga: r } = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciRegistrazione(tx, riga()),
    );
    await expect(admin`update registrazione set valori = '{}' where id = ${r.id}`).rejects.toThrow(
      /non si modificano/,
    );
    await expect(admin`delete from registrazione where id = ${r.id}`).rejects.toThrow(
      /non si modificano/,
    );
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        inserisciRegistrazione(tx, { ...riga(), esito: 'non_conforme' }),
      ),
    ).rejects.toThrow();
  });

  it('F-274: «senza limite» è un esito ammesso, uno sconosciuto no', async () => {
    const { riga: r } = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciRegistrazione(tx, { ...riga(), esito: 'senza_limite' }),
    );
    expect(r.esito).toBe('senza_limite');
    await expect(
      withTenant(conn.db, ctx(A), (tx) =>
        inserisciRegistrazione(tx, { ...riga(), esito: 'inventato' }),
      ),
    ).rejects.toThrow();
  });

  it('isolamento tenant e sede', async () => {
    const { riga: r } = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciRegistrazione(tx, riga()),
    );
    expect(await withTenant(conn.db, ctx(B), (tx) => leggiRegistrazione(tx, r.id))).toBeNull();
    expect(
      await withTenant(conn.db, ctx(A, [S2]), (tx) => leggiRegistrazione(tx, r.id)),
    ).toBeNull();
    await expect(
      withTenant(conn.db, ctx(A, [S2]), (tx) => inserisciRegistrazione(tx, riga())),
    ).rejects.toThrow();
  });

  it('correzioni (F-031): catena lineare, motivo obbligatorio, una sola correzione per versione', async () => {
    const { riga: r1 } = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciRegistrazione(tx, riga()),
    );
    const correzione = (
      sostituisceId: string,
      versione: number,
      motivo = 'Valore digitato male',
    ) => ({
      ...riga(),
      valori: { temperatura: 2.5 },
      versione,
      sostituisceId,
      motivoCorrezione: motivo,
    });
    const r2 = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciCorrezione(tx, correzione(r1.id, 2)),
    );
    expect(r2?.sostituisceId).toBe(r1.id);
    // Seconda correzione della stessa versione: rifiutata (null), la catena resta lineare.
    expect(
      await withTenant(conn.db, ctx(A), (tx) => inserisciCorrezione(tx, correzione(r1.id, 2))),
    ).toBeNull();
    const r3 = await withTenant(conn.db, ctx(A), (tx) =>
      inserisciCorrezione(tx, correzione(r2?.id ?? '', 3)),
    );
    for (const id of [r1.id, r2?.id ?? '', r3?.id ?? '']) {
      const catena = await withTenant(conn.db, ctx(A), (tx) => catenaVersioni(tx, id));
      expect(catena.map((r) => r.versione)).toEqual([1, 2, 3]);
    }
    // L'originale resta com'era.
    expect(
      (await withTenant(conn.db, ctx(A), (tx) => leggiRegistrazione(tx, r1.id)))?.valori,
    ).toEqual({ temperatura: 3.5 });
    // "Oggi" mostra solo la versione corrente.
    const oggi = await withTenant(conn.db, ctx(A), (tx) =>
      oggiDellaSede(tx, S, new Date('2026-01-15T00:00:00Z'), new Date('2026-01-16T00:00:00Z')),
    );
    const fatti = oggi.fatti.map((f) => f.registrazioneId);
    expect(fatti).toContain(r3?.id);
    expect(fatti).not.toContain(r1.id);
    expect(fatti).not.toContain(r2?.id);
    // Correzione senza motivo: vincolo del DB.
    await expect(
      admin`insert into registrazione (id, tenant_id, sede_id, punto_controllo_id, modello_id, modello_versione, eseguita_il, eseguita_da, valori, esito, sostituisce_id)
        values (${randomUUID()}, ${A}, ${S}, ${P}, ${M}, 1, now(), ${U}, '{}', 'conforme', ${r3?.id ?? ''})`,
    ).rejects.toThrow();
    // Altro tenant: la catena non è visibile.
    expect(await withTenant(conn.db, ctx(B), (tx) => catenaVersioni(tx, r1.id))).toEqual([]);
  });
});
