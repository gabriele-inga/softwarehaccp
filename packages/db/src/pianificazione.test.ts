/** Controlli attesi (F-029) su PostgreSQL reale: allineamento, passato intatto, mancati, isolamento. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { withTenant, type ContestoTenant } from './contesto.js';
import { creaModello } from './modelli.js';
import { allineaAttesi, attesiDellaSede, segnaMancati } from './pianificazione.js';
import { creaPunto } from './punti.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
let conn: ConnessioneDb;
const A = randomUUID();
const B = randomUUID();
const S = randomUUID();
const U = randomUUID();
const ctx = (tenantId: string): ContestoTenant => ({ tenantId, userId: U, sedi: '*' });

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A'), (${B}, 'B')`;
  await admin`insert into sede (id, tenant_id, nome) values (${S}, ${A}, 'S')`;
  await admin`insert into utente (id, email) values (${U}, ${`${U}@esempio.test`})`;
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function nuovoPunto() {
  return withTenant(conn.db, ctx(A), async (tx) => {
    const m = await creaModello(tx, {
      tenantId: A,
      tipo: 'temperatura',
      nome: 'T',
      template: null,
      campi: [],
      creataDa: U,
    });
    return creaPunto(tx, {
      tenantId: A,
      sedeId: S,
      modelloId: m.id,
      nome: 'P',
      localeId: null,
      limiti: {},
      frequenza: null,
      apreNcAuto: false,
      azioniCorrettive: [],
      puntoCriticoCodice: null,
      attivo: true,
      configurato: true,
    });
  });
}

const ora = (h: number) => new Date(Date.UTC(2026, 0, 15, h));
const finestra = (h: number) => ({ inizio: ora(h), fine: ora(h + 1) });

async function stati(puntoId: string) {
  const r = await admin<{ h: number; stato: string }[]>`
    select extract(hour from finestra_inizio at time zone 'UTC')::int as h, stato from controllo_atteso
    where punto_controllo_id = ${puntoId} order by finestra_inizio`;
  return r.map((x) => `${String(x.h)}:${x.stato}`);
}

describe('controlli attesi', () => {
  it('idempotente; cambio di frequenza: futuro rigenerato, passato intatto; riattivazione', async () => {
    const p = await nuovoPunto();
    const adesso = ora(9);
    const allinea = (hh: number[], quando = adesso) =>
      withTenant(conn.db, ctx(A), (tx) => allineaAttesi(tx, p, hh.map(finestra), quando));

    // Alle 6 si pianificano 7, 10, 12; di nuovo: nessun duplicato.
    expect(await allinea([7, 10, 12], ora(6))).toEqual({ inserite: 3, annullate: 0 });
    expect(await allinea([7, 10, 12], ora(6))).toEqual({ inserite: 0, annullate: 0 });
    // Alle 9 cambia la frequenza: la finestra delle 7 (già passata) resta; le future si rigenerano.
    expect(await allinea([11, 12])).toEqual({ inserite: 1, annullate: 1 });
    expect(await stati(p.id)).toEqual(['7:atteso', '10:annullato', '11:atteso', '12:atteso']);
    // Tornando all'orario di prima la finestra annullata si riattiva.
    await allinea([10, 11, 12]);
    expect(await stati(p.id)).toEqual(['7:atteso', '10:atteso', '11:atteso', '12:atteso']);
    // Punto disattivato: nessuna finestra futura.
    await allinea([]);
    expect(await stati(p.id)).toEqual(['7:atteso', '10:annullato', '11:annullato', '12:annullato']);
  });

  it('finestre chiuse ⇒ mancato; isolamento tra tenant', async () => {
    const p = await nuovoPunto();
    await withTenant(conn.db, ctx(A), (tx) =>
      allineaAttesi(tx, p, [finestra(14), finestra(16)], ora(13)),
    );
    // Un altro tenant non vede né chiude i controlli di A.
    expect(await withTenant(conn.db, ctx(B), (tx) => segnaMancati(tx, ora(20)))).toEqual([]);
    expect(
      await withTenant(conn.db, ctx(B), (tx) => attesiDellaSede(tx, S, ora(0), ora(23))),
    ).toEqual([]);
    const chiusi = await withTenant(conn.db, ctx(A), (tx) => segnaMancati(tx, ora(15)));
    expect(chiusi.length).toBeGreaterThanOrEqual(1);
    expect((await stati(p.id)).slice(-2)).toEqual(['14:mancato', '16:atteso']);
  });
});
