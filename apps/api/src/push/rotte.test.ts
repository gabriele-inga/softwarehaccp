/**
 * Notifiche push (F-094): iscrizione dal profilo con la chiave pubblica VAPID, solo servizi push
 * dei browser (niente indirizzi interni), RLS per utente, disiscrizione; canale push nelle regole
 * solo con la funzione `notifiche_push` (piano Pro).
 */
import { createECDH } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const ecdh = createECDH('prime256v1');
ecdh.generateKeys();
const CHIAVE = ecdh.getPublicKey().toString('base64url');
const appTest = creaAppTest({ chiavePubblicaPush: CHIAVE });
const senzaChiavi = creaAppTest();
afterAll(async () => {
  await appTest.chiudi();
  await senzaChiavi.chiudi();
});
const { chiama, utente, azienda } = scenario(appTest);

const browser = () => {
  const b = createECDH('prime256v1');
  b.generateKeys();
  return {
    p256dh: b.getPublicKey().toString('base64url'),
    auth: Buffer.alloc(16, 3).toString('base64url'),
  };
};
const FCM = 'https://fcm.googleapis.com/fcm/send/';

describe('notifiche push (F-094)', () => {
  it('iscrizione, elenco dei propri dispositivi e disiscrizione', async () => {
    const anna = await utente('Anna');
    const bruno = await utente('Bruno');
    expect((await chiama('GET', '/me/push', anna)).json()).toEqual({
      chiavePubblica: CHIAVE,
      dispositivi: [],
    });
    const endpoint = `${FCM}anna-telefono`;
    const iscritta = await chiama('POST', '/me/push/iscrizioni', anna, {
      endpoint,
      keys: browser(),
      dispositivo: 'Android · Chrome',
    });
    expect(iscritta.statusCode, iscritta.body).toBe(200);
    expect(iscritta.json()).toMatchObject({
      dispositivi: [{ endpoint, dispositivo: 'Android · Chrome', ultimoInvioIl: null }],
    });
    // Ripetere l'iscrizione dello stesso browser aggiorna, non duplica.
    await chiama('POST', '/me/push/iscrizioni', anna, { endpoint, keys: browser() });
    expect(
      (await chiama('GET', '/me/push', anna)).json<{ dispositivi: unknown[] }>().dispositivi,
    ).toHaveLength(1);
    // RLS: Bruno non vede i dispositivi di Anna né li toglie.
    expect((await chiama('GET', '/me/push', bruno)).json()).toMatchObject({ dispositivi: [] });
    await chiama('POST', '/me/push/disiscrizione', bruno, { endpoint });
    const [r] = await appTest.admin<{ n: number }[]>`
      select count(*)::int as n from sottoscrizione_push where utente_id = ${anna.id}`;
    expect(r?.n).toBe(1);
    const tolta = await chiama('POST', '/me/push/disiscrizione', anna, { endpoint });
    expect(tolta.json()).toMatchObject({ dispositivi: [] });
    // Senza sessione: 401.
    const anonimo = await appTest.app.inject({ method: 'GET', url: '/api/v1/me/push' });
    expect(anonimo.statusCode).toBe(401);
  });

  it('solo i servizi push dei browser e chiavi valide', async () => {
    const u = await utente();
    for (const endpoint of [
      'http://fcm.googleapis.com/fcm/send/x', // non https
      'https://127.0.0.1/push', // indirizzo interno
      'https://fcm.googleapis.com.attaccante.example/x',
      'https://fcm.googleapis.com:8443/x',
      'https://evil.example/notify.windows.com',
    ]) {
      const r = await chiama('POST', '/me/push/iscrizioni', u, { endpoint, keys: browser() });
      expect(r.statusCode, endpoint).toBe(400);
    }
    const chiaviSbagliate = await chiama('POST', '/me/push/iscrizioni', u, {
      endpoint: `${FCM}x`,
      keys: { p256dh: 'corta', auth: 'x' },
    });
    expect(chiaviSbagliate.statusCode).toBe(400);
    const edge = await chiama('POST', '/me/push/iscrizioni', u, {
      endpoint: 'https://wns2-par02p.notify.windows.com/w/?token=abc',
      keys: browser(),
    });
    expect(edge.statusCode, edge.body).toBe(200);
  });

  it('server senza chiavi VAPID: iscrizione rifiutata', async () => {
    const s = scenario(senzaChiavi);
    const u = await s.utente();
    expect((await s.chiama('GET', '/me/push', u)).json()).toEqual({
      chiavePubblica: null,
      dispositivi: [],
    });
    const r = await s.chiama('POST', '/me/push/iscrizioni', u, {
      endpoint: `${FCM}y`,
      keys: browser(),
    });
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ errore: { codice: 'PUSH_NON_CONFIGURATE' } });
  });

  it('canale push nelle regole solo con la funzione notifiche_push', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const regola = {
      sedeId: null,
      evento: 'giacenza.scaduta',
      ruoli: ['responsabile_haccp'],
      utenti: [],
      canali: ['in_app', 'push'],
      anticipoMinuti: null,
      attiva: true,
    };
    const conPro = await chiama('PUT', `${t}/regole-notifica`, amministratore, regola);
    expect(conPro.statusCode, conPro.body).toBe(200);
    await appTest.admin`update tenant set piano = 'base' where id = ${tenantId}`;
    const base = await chiama('PUT', `${t}/regole-notifica`, amministratore, regola);
    expect(base.statusCode).toBe(403);
    expect(base.json()).toMatchObject({ errore: { codice: 'FUNZIONE_NON_INCLUSA' } });
    const senzaPush = await chiama('PUT', `${t}/regole-notifica`, amministratore, {
      ...regola,
      canali: ['in_app'],
    });
    expect(senzaPush.statusCode).toBe(200);
  });
});
