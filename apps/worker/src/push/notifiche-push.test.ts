/**
 * Notifiche push (F-094) su PostgreSQL reale con un servizio push finto (server HTTP locale che
 * decifra il messaggio come il browser): consegna a tutti i dispositivi, iscrizione scaduta
 * (410) cancellata, errore con backoff, niente invio senza la funzione Pro o senza chiavi.
 */
import { createDecipheriv, createECDH, createHmac, randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { accodaNotifica, creaDb, smistaNotifiche, withTenant, type ConnessioneDb } from '@haccp/db';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { contestoSistema, type ContestoJob, type DefinizioneJob } from '../coda.js';
import {
  jobNotifichePush,
  NOME_NOTIFICHE_PUSH_TENANT,
  type OpzioniPush,
} from './notifiche-push.js';
import { generaChiaviVapid } from './web-push.js';

const { url, urlAdmin } = inject('dbTest');
let conn: ConnessioneDb;
let admin: postgres.Sql;

/** Browser finto: chiavi P-256 e segreto, per decifrare ciò che riceve il servizio push. */
function browser() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = Buffer.alloc(16, Math.floor(Math.random() * 255));
  return {
    p256dh: ecdh.getPublicKey().toString('base64url'),
    auth: auth.toString('base64url'),
    decifra(c: Buffer): unknown {
      const h = (k: Buffer, d: Buffer) => createHmac('sha256', k).update(d).digest();
      const hk = (s: Buffer, i: Buffer, info: Buffer, n: number) =>
        h(h(s, i), Buffer.concat([info, Buffer.from([1])])).subarray(0, n);
      const sale = c.subarray(0, 16);
      const pub = c.subarray(21, 86);
      const ikm = hk(
        auth,
        ecdh.computeSecret(pub),
        Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), pub]),
        32,
      );
      const d = createDecipheriv(
        'aes-128-gcm',
        hk(sale, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
        hk(sale, ikm, Buffer.from('Content-Encoding: nonce\0'), 12),
      );
      const corpo = c.subarray(86);
      d.setAuthTag(corpo.subarray(-16));
      const chiaro = Buffer.concat([d.update(corpo.subarray(0, -16)), d.final()]);
      return JSON.parse(chiaro.subarray(0, -1).toString()) as unknown;
    },
  };
}

/** Servizio push finto: risponde con lo stato scelto per percorso e registra le richieste. */
const ricevute: { percorso: string; headers: Record<string, unknown>; corpo: Buffer }[] = [];
const risposte = new Map<string, number>();
let server: Server;
let base = '';

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  server = createServer((req, res) => {
    const parti: Buffer[] = [];
    req.on('data', (p: Buffer) => parti.push(p));
    req.on('end', () => {
      const percorso = req.url ?? '';
      ricevute.push({ percorso, headers: req.headers, corpo: Buffer.concat(parti) });
      res.statusCode = risposte.get(percorso) ?? 201;
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

const vapid = { ...generaChiaviVapid(), contatto: 'mailto:operatore@esempio.test' };
const opzioni: OpzioniPush = { vapid, endpointAmmesso: (e) => e.startsWith(base) };

async function esegui(tenantId: string, o: OpzioniPush, adesso = new Date(Date.now() + 60_000)) {
  const job = jobNotifichePush(o, () => adesso).find(
    (j) => j.nome === NOME_NOTIFICHE_PUSH_TENANT,
  ) as DefinizioneJob<{ tenantId: string }>;
  const ctx: ContestoJob = {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: () => Promise.resolve(null),
  };
  await job.esegui({ tenantId }, ctx);
}

async function scenario(piano: 'base' | 'pro') {
  const tenantId = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale, piano) values (${tenantId}, 'T', ${piano})`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  const [n] = await admin<{ id: string }[]>`
    insert into notifica (tenant_id, utente_id, evento, titolo, corpo, link, chiave_dedup)
    values (${tenantId}, ${utente}, 'giacenza.scaduta', 'Alimento scaduto: Ragù',
      'Lotto L-1 — da consumare entro il 12/12/2026', ${`/t/${tenantId}/giacenze`}, ${randomUUID()})
    returning id`;
  const [i] = await admin<{ id: string }[]>`
    insert into notifica_invio (tenant_id, notifica_id, canale)
    values (${tenantId}, ${n?.id ?? ''}, 'push') returning id`;
  const iscrivi = async (percorso: string) => {
    const b = browser();
    await admin`insert into sottoscrizione_push (utente_id, endpoint, p256dh, auth)
      values (${utente}, ${`${base}${percorso}`}, ${b.p256dh}, ${b.auth})`;
    return b;
  };
  const invio = async () =>
    (
      await admin<{ stato: string; tentativi: number }[]>`
        select stato, tentativi from notifica_invio where id = ${i?.id ?? ''}`
    )[0];
  const iscrizioni = async () =>
    (
      await admin<{ endpoint: string; errori: number }[]>`
        select endpoint, errori from sottoscrizione_push where utente_id = ${utente}
        order by endpoint`
    ).map((r) => ({ percorso: r.endpoint.slice(base.length), errori: r.errori }));
  return { tenantId, iscrivi, invio, iscrizioni };
}

describe('notifiche push (F-094)', () => {
  it('consegna cifrata a ogni dispositivo; iscrizione scaduta (410) cancellata', async () => {
    const s = await scenario('pro');
    const telefono = await s.iscrivi(`/telefono-${randomUUID()}`);
    const vecchio = `/vecchio-${randomUUID()}`;
    await s.iscrivi(vecchio);
    risposte.set(vecchio, 410);
    const prima = ricevute.length;
    await esegui(s.tenantId, opzioni);
    expect(await s.invio()).toEqual({ stato: 'inviata', tentativi: 1 });
    const nuove = ricevute.slice(prima);
    expect(nuove).toHaveLength(2);
    const alTelefono = nuove.find((r) => r.percorso.startsWith('/telefono'));
    expect(alTelefono?.headers).toMatchObject({
      'content-encoding': 'aes128gcm',
      ttl: '86400',
      authorization: expect.stringMatching(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/) as unknown,
    });
    expect(telefono.decifra(alTelefono?.corpo ?? Buffer.alloc(0))).toEqual({
      titolo: 'Alimento scaduto: Ragù',
      corpo: 'Lotto L-1 — da consumare entro il 12/12/2026',
      link: `/t/${s.tenantId}/giacenze`,
    });
    // L'iscrizione scaduta non c'è più; il testo non passa in chiaro.
    expect((await s.iscrizioni()).map((i) => i.percorso)).toEqual([
      expect.stringMatching(/^\/telefono/),
    ]);
    expect(alTelefono?.corpo.toString()).not.toContain('Ragù');
  });

  it('errore del servizio push: ritenta con backoff', async () => {
    const s = await scenario('pro');
    const p = `/guasto-${randomUUID()}`;
    await s.iscrivi(p);
    risposte.set(p, 503);
    await esegui(s.tenantId, opzioni);
    expect(await s.invio()).toEqual({ stato: 'in_coda', tentativi: 1 });
    expect(await s.iscrizioni()).toEqual([{ percorso: p, errori: 1 }]);
  });

  it('niente invio senza la funzione Pro, senza chiavi o fuori dai servizi ammessi', async () => {
    const base_ = await scenario('base');
    await base_.iscrivi(`/x-${randomUUID()}`);
    const prima = ricevute.length;
    await esegui(base_.tenantId, opzioni);
    expect(await base_.invio()).toEqual({ stato: 'annullata', tentativi: 1 });

    const senzaChiavi = await scenario('pro');
    await senzaChiavi.iscrivi(`/y-${randomUUID()}`);
    await esegui(senzaChiavi.tenantId, { vapid: undefined });
    expect(await senzaChiavi.invio()).toEqual({ stato: 'annullata', tentativi: 1 });

    // Con il controllo vero degli host (solo i servizi push dei browser) il server locale no.
    const ssrf = await scenario('pro');
    await ssrf.iscrivi(`/z-${randomUUID()}`);
    await esegui(ssrf.tenantId, { vapid });
    expect(await ssrf.invio()).toEqual({ stato: 'annullata', tentativi: 1 });
    expect(ricevute.length).toBe(prima);
  });

  it('smistamento: canale push della regola, salvo chi l’ha spento nelle preferenze', async () => {
    const tenantId = randomUUID();
    const [anna, bruno] = [randomUUID(), randomUUID()];
    await admin`insert into tenant (id, ragione_sociale, piano) values (${tenantId}, 'T', 'pro')`;
    for (const u of [anna, bruno]) {
      await admin`insert into utente (id, email) values (${u}, ${`${u}@esempio.test`})`;
      await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${u}, ${tenantId}, 'responsabile_haccp', 'attivo', true)`;
    }
    await admin`insert into regola_notifica (tenant_id, evento, ruoli, canali)
      values (${tenantId}, 'giacenza.scaduta', '{responsabile_haccp}', '{in_app,push}')`;
    await admin`insert into preferenza_notifica (utente_id, evento, canale, attiva)
      values (${bruno}, 'giacenza.scaduta', 'push', false)`;
    await withTenant(conn.db, contestoSistema(tenantId), async (tx) => {
      await accodaNotifica(tx, {
        tenantId,
        sedeId: null,
        evento: 'giacenza.scaduta',
        chiave: `prova:${randomUUID()}`,
        titolo: 'Alimento scaduto',
        link: '/x',
        ruoli: ['responsabile_haccp'],
      });
      await smistaNotifiche(tx);
    });
    const invii = await admin<{ utente_id: string; canale: string }[]>`
      select n.utente_id, i.canale from notifica_invio i join notifica n on n.id = i.notifica_id
       where i.tenant_id = ${tenantId}`;
    expect(invii).toEqual([{ utente_id: anna, canale: 'push' }]);
  });
});
