/** Smistamento delle notifiche (F-066) su PostgreSQL reale: destinatari, ambito, doppioni. */
import { randomUUID } from 'node:crypto';
import { accodaNotifica, creaDb, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema, type ContestoJob, type DefinizioneJob } from './coda.js';
import { jobNotifiche, NOME_NOTIFICHE_TENANT } from './notifiche.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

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

async function esegui(tenantId: string) {
  const perTenant = jobNotifiche().find((j) => j.nome === NOME_NOTIFICHE_TENANT) as DefinizioneJob<{
    tenantId: string;
  }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.resolve(null),
  };
  await perTenant.esegui({ tenantId }, ctx);
}

async function azienda() {
  const tenantId = randomUUID();
  const s1 = randomUUID();
  const s2 = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'T')`;
  await admin`insert into sede (id, tenant_id, nome) values (${s1}, ${tenantId}, 'S1'), (${s2}, ${tenantId}, 'S2')`;
  const membro = async (
    ruolo: string,
    sedi: string[] | '*',
    { stato = 'attivo', validoAl = null as Date | null } = {},
  ) => {
    const utente = randomUUID();
    const m = randomUUID();
    await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
    const validoDal = validoAl ? new Date(validoAl.getTime() - 86_400_000) : new Date();
    await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, valido_al)
      values (${m}, ${utente}, ${tenantId}, ${ruolo}, ${stato}, ${sedi === '*'}, ${validoDal}, ${validoAl})`;
    if (sedi !== '*')
      for (const s of sedi)
        await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${m}, ${s})`;
    return utente;
  };
  return { tenantId, s1, s2, membro };
}

const destinatari = async (chiave: string) =>
  (
    await admin<{ utente_id: string }[]>`
      select utente_id from notifica where chiave_dedup = ${chiave} order by utente_id`
  ).map((r) => r.utente_id);

describe('notifiche-smista', () => {
  it('ruoli nell’ambito di sede, membership attive e valide, escluso l’autore, senza doppioni', async () => {
    const { tenantId, s1, s2, membro } = await azienda();
    const respTutte = await membro('responsabile_haccp', '*');
    const respS1 = await membro('responsabile_haccp', [s1]);
    const respS2 = await membro('responsabile_haccp', [s2]);
    const adminT = await membro('admin', '*');
    await membro('dipendente', [s1]);
    await membro('responsabile_haccp', [s1], { stato: 'revocato' });
    await membro('responsabile_haccp', [s1], { validoAl: new Date(Date.now() - 60_000) });
    const accoda = (chiave: string, extra: object) =>
      withTenant(conn.db, contestoSistema(tenantId), (tx) =>
        accodaNotifica(tx, {
          tenantId,
          sedeId: s1,
          evento: 'valore.fuori_limite',
          chiave,
          titolo: 'Fuori limite: Frigo',
          link: `/t/${tenantId}/registri/x`,
          ...extra,
        }),
      );
    await accoda('reg:1', { ruoli: ['responsabile_haccp', 'admin'], escludi: [adminT] });
    await esegui(tenantId);
    expect(await destinatari('reg:1')).toEqual([respTutte, respS1].sort());
    expect(await destinatari('reg:1')).not.toContain(respS2);

    // Stesso evento di nuovo: nessun doppione; outbox già elaborata non si ripete.
    await accoda('reg:1', { ruoli: ['responsabile_haccp'] });
    await esegui(tenantId);
    expect(await destinatari('reg:1')).toEqual([respTutte, respS1].sort());
    const [da] = await admin<{ n: number }[]>`
      select count(*)::int as n from notifica_outbox where tenant_id = ${tenantId} and elaborata_il is null`;
    expect(da?.n).toBe(0);

    // Utente indicato ma senza accesso alla sede: nessuna notifica.
    await accoda('nc:1:assegnata', { utenti: [respS2] });
    await esegui(tenantId);
    expect(await destinatari('nc:1:assegnata')).toEqual([]);

    // Un altro tenant non riceve nulla e non elabora l'outbox altrui.
    const altra = await azienda();
    const respAltra = await altra.membro('responsabile_haccp', '*');
    await accoda('reg:2', { ruoli: ['responsabile_haccp'] });
    await esegui(altra.tenantId);
    expect(await destinatari('reg:2')).toEqual([]);
    await esegui(tenantId);
    expect(await destinatari('reg:2')).not.toContain(respAltra);
  });

  it('regole (F-067): la regola di sede prevale sull’aziendale; disattivata non notifica, solo email senza badge', async () => {
    const { tenantId, s1, s2, membro } = await azienda();
    const resp = await membro('responsabile_haccp', '*');
    const adminT = await membro('admin', '*');
    const dip1 = await membro('dipendente', [s1]);
    const assegnato = await membro('dipendente', [s1, s2]);
    const regola = (sedeId: string | null, ruoli: string[], extra: Record<string, unknown> = {}) =>
      admin`insert into regola_notifica (tenant_id, sede_id, evento, ruoli, canali, attiva)
        values (${tenantId}, ${sedeId}, 'valore.fuori_limite', ${ruoli},
          ${(extra['canali'] as string[] | undefined) ?? ['in_app']},
          ${(extra['attiva'] as boolean | undefined) ?? true})`;
    // ESEMPIO – destinatari scelti solo per la prova.
    await regola(null, ['admin']);
    await regola(s1, ['dipendente']);
    const accoda = (chiave: string, sedeId: string, extra: object = {}) =>
      withTenant(conn.db, contestoSistema(tenantId), (tx) =>
        accodaNotifica(tx, {
          tenantId,
          sedeId,
          evento: 'valore.fuori_limite',
          chiave,
          titolo: 'Fuori limite',
          link: '/x',
          ruoli: ['responsabile_haccp'],
          ...extra,
        }),
      );
    await accoda('r:s1', s1, { utenti: [assegnato] });
    await accoda('r:s2', s2);
    await esegui(tenantId);
    // Sede 1: regola di sede (dipendenti) + l'utente indicato dall'evento; sede 2: aziendale.
    expect(await destinatari('r:s1')).toEqual([dip1, assegnato].sort());
    expect(await destinatari('r:s2')).toEqual([adminT]);
    expect(await destinatari('r:s2')).not.toContain(resp);

    await admin`update regola_notifica set attiva = false where tenant_id = ${tenantId} and sede_id = ${s1}`;
    await admin`update regola_notifica set canali = '{email}' where tenant_id = ${tenantId} and sede_id is null`;
    await accoda('r2:s1', s1);
    await accoda('r2:s2', s2);
    await esegui(tenantId);
    expect(await destinatari('r2:s1')).toEqual([]);
    // F-071: solo email ⇒ notifica registrata già letta (niente badge) e invio email in coda.
    expect(await destinatari('r2:s2')).toEqual([adminT]);
    const [n] = await admin<{ letta: boolean; invii: number }[]>`
      select n.letta_il is not null as letta,
        (select count(*)::int from notifica_invio i where i.notifica_id = n.id) as invii
      from notifica n where n.chiave_dedup = 'r2:s2'`;
    expect(n).toEqual({ letta: true, invii: 1 });
  });
});
