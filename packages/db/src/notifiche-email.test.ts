/** F-071 su PostgreSQL reale: invii email dalla regola, preferenze, digest e disiscrizione. */
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { leggiDestinazione, urlAdminPer } from './amministrazione.js';
import { creaDb, type ConnessioneDb } from './client.js';
import { UTENTE_SISTEMA, withTenant, withUtente } from './contesto.js';
import {
  accodaNotifica,
  disiscriviDigest,
  esitoInvio,
  inviiDaFare,
  leggiDigest,
  notificheDigestCandidate,
  preferenzeUtente,
  salvaDigest,
  salvaPreferenze,
  segnaInDigest,
  smistaNotifiche,
} from './notifiche.js';

const { url, urlAdmin } = inject('dbTest');
let admin: postgres.Sql;
let conn: ConnessioneDb;
const A = randomUUID();
const B = randomUUID();
const sistema = (tenantId: string) => ({ tenantId, userId: UTENTE_SISTEMA, sedi: '*' as const });

beforeAll(async () => {
  admin = postgres(urlAdminPer(urlAdmin, leggiDestinazione(url).nomeDb), {
    max: 1,
    onnotice: () => undefined,
  });
  conn = creaDb(url, { max: 2 });
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'Trattoria'), (${B}, 'Pizzeria')`;
});
afterAll(async () => {
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function utente(tenants: string[], ruolo = 'responsabile_haccp') {
  const id = randomUUID();
  await admin`insert into utente (id, email) values (${id}, ${`${id}@esempio.test`})`;
  for (const t of tenants)
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${id}, ${t}, ${ruolo}, 'attivo', true)`;
  return id;
}

const evento = (tenantId: string, chiave: string, ev = 'nc.aperta') =>
  withTenant(conn.db, sistema(tenantId), async (tx) => {
    await accodaNotifica(tx, {
      tenantId,
      sedeId: null,
      evento: ev,
      chiave,
      titolo: `Titolo ${chiave}`,
      corpo: 'Dettaglio riservato',
      link: `/t/${tenantId}/nc`,
      ruoli: ['responsabile_haccp'],
    });
    return smistaNotifiche(tx);
  });

describe('notifiche email (F-071)', () => {
  it('regola con email ⇒ invio in coda, salvo preferenza spenta; backoff fino a fallita', async () => {
    const t = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${t}, 'T')`;
    const conEmail = await utente([t]);
    const senza = await utente([t]);
    await withUtente(conn.db, senza, (tx) =>
      salvaPreferenze(tx, senza, [{ evento: 'nc.aperta', canale: 'email', attiva: false }]),
    );
    // Senza regola: solo in-app.
    await evento(t, 'a');
    expect(await admin`select 1 from notifica_invio where tenant_id = ${t}`).toHaveLength(0);
    await admin`insert into regola_notifica (tenant_id, evento, ruoli, canali)
      values (${t}, 'nc.aperta', '{responsabile_haccp}', '{email}')`;
    await evento(t, 'b');
    const invii = await admin<{ utente_id: string; letta: boolean }[]>`
      select n.utente_id, n.letta_il is not null as letta from notifica_invio i
      join notifica n on n.id = i.notifica_id where i.tenant_id = ${t}`;
    expect(invii).toEqual([{ utente_id: conEmail, letta: true }]);

    const adesso = new Date();
    let [invio] = await withTenant(conn.db, sistema(t), (tx) => inviiDaFare(tx, adesso));
    expect(invio).toMatchObject({ utenteId: conEmail, titolo: 'Titolo b', tentativi: 0 });
    for (let i = 0; i < 5; i++) {
      await withTenant(conn.db, sistema(t), (tx) =>
        esitoInvio(
          tx,
          invio ?? { id: '', tentativi: 0 },
          { tipo: 'errore', errore: 'smtp' },
          adesso,
        ),
      );
      // Prima del backoff non si ritenta.
      expect(await withTenant(conn.db, sistema(t), (tx) => inviiDaFare(tx, adesso))).toEqual([]);
      [invio] = await withTenant(conn.db, sistema(t), (tx) =>
        inviiDaFare(tx, new Date(adesso.getTime() + 60 * 60_000)),
      );
      if (i < 4) expect(invio?.tentativi).toBe(i + 1);
    }
    const [stato] = await admin<{ stato: string; tentativi: number }[]>`
      select stato, tentativi from notifica_invio where tenant_id = ${t}`;
    expect(stato).toEqual({ stato: 'fallita', tentativi: 5 });
    // Un altro tenant non vede gli invii.
    expect(await withTenant(conn.db, sistema(B), (tx) => inviiDaFare(tx, new Date()))).toEqual([]);
  });

  it('preferenze e digest: solo le proprie; funzioni del digest solo per il sistema', async () => {
    const u1 = await utente([]);
    const u2 = await utente([]);
    await withUtente(conn.db, u1, (tx) =>
      salvaPreferenze(tx, u1, [{ evento: 'nc.aperta', canale: 'digest', attiva: false }]),
    );
    expect(await withUtente(conn.db, u2, (tx) => preferenzeUtente(tx, u1))).toEqual([]);
    await expect(
      withUtente(conn.db, u2, (tx) =>
        salvaPreferenze(tx, u1, [{ evento: 'nc.aperta', canale: 'email', attiva: false }]),
      ),
    ).rejects.toThrow();
    await withUtente(conn.db, u1, (tx) => salvaDigest(tx, u1, { ora: 7 }));
    expect(await withUtente(conn.db, u2, (tx) => leggiDigest(tx, u1))).toBeNull();
    await expect(withUtente(conn.db, u1, (tx) => notificheDigestCandidate(tx))).rejects.toThrow();
    await expect(withUtente(conn.db, u1, (tx) => segnaInDigest(tx, u1, []))).rejects.toThrow();
  });

  it('digest: una voce per notifica non letta, più aziende, esclusioni; disiscrizione', async () => {
    const consulente = await utente([A, B], 'consulente');
    await admin`insert into regola_notifica (tenant_id, evento, ruoli) values
      (${A}, 'nc.aperta', '{consulente}'), (${B}, 'nc.aperta', '{consulente}'),
      (${A}, 'valore.fuori_limite', '{consulente}')`;
    await evento(A, `d1-${consulente}`);
    await evento(B, `d2-${consulente}`);
    await evento(A, `d3-${consulente}`, 'valore.fuori_limite');
    await evento(A, `d4-${consulente}`);
    await admin`update notifica set letta_il = now() where chiave_dedup = ${`d4-${consulente}`}`;
    await withUtente(conn.db, consulente, (tx) =>
      salvaPreferenze(tx, consulente, [
        { evento: 'valore.fuori_limite', canale: 'digest', attiva: false },
      ]),
    );
    const candidate = async () =>
      (await withUtente(conn.db, UTENTE_SISTEMA, (tx) => notificheDigestCandidate(tx))).filter(
        (n) => n.utenteId === consulente,
      );
    const voci = await candidate();
    expect(voci.map((v) => `${v.azienda}|${v.titolo}`)).toEqual([
      `Pizzeria|Titolo d2-${consulente}`,
      `Trattoria|Titolo d1-${consulente}`,
    ]);
    await withUtente(conn.db, UTENTE_SISTEMA, (tx) =>
      segnaInDigest(
        tx,
        consulente,
        voci.map((v) => v.id),
      ),
    );
    expect(await candidate()).toEqual([]);
    // Membership revocata: niente digest di quell'azienda.
    await evento(B, `d5-${consulente}`);
    await admin`update membership set stato = 'revocato' where utente_id = ${consulente} and tenant_id = ${B}`;
    expect(await candidate()).toEqual([]);

    const d = await withUtente(conn.db, UTENTE_SISTEMA, (tx) =>
      salvaDigest(tx, consulente, { ora: 18 }),
    );
    expect(d.tokenDisiscrizione).toMatch(/^[0-9a-f]{64}$/);
    expect(await disiscriviDigest(conn.db, 'x'.repeat(64))).toBe(false);
    expect(await disiscriviDigest(conn.db, d.tokenDisiscrizione)).toBe(true);
    expect(
      (await withUtente(conn.db, consulente, (tx) => leggiDigest(tx, consulente)))?.attivo,
    ).toBe(false);
  });
});
