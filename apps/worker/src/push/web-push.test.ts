/** Web Push (F-094): cifratura con i valori dell'appendice A di RFC 8291 e firma VAPID. */
import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { autorizzazioneVapid, cifraMessaggio, generaChiaviVapid } from './web-push.js';

const b = (s: string) => Buffer.from(s.replace(/\s/g, ''), 'base64url');

describe('cifratura aes128gcm (RFC 8291, appendice A)', () => {
  it('riproduce il messaggio dell’esempio della sezione 5', () => {
    const cifrato = cifraMessaggio(
      Buffer.from('When I grow up, I want to be a watermelon'),
      {
        p256dh:
          'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        auth: 'BTBZMqHH6r4Tts7J_aSIgg',
      },
      {
        chiavePrivata: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'),
        sale: b('DGv6ra1nlYgDCS1FRnbzlw'),
      },
    );
    expect(cifrato.toString('base64url')).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
        'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
        'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
    );
  });

  it('con chiave e sale casuali il browser decifra il messaggio', () => {
    const browser = createECDH('prime256v1');
    browser.generateKeys();
    const auth = Buffer.alloc(16, 7);
    const testo = Buffer.from(JSON.stringify({ titolo: 'Alimento scaduto: Ragù' }));
    const c = cifraMessaggio(testo, {
      p256dh: browser.getPublicKey().toString('base64url'),
      auth: auth.toString('base64url'),
    });
    // Decifratura come il browser (RFC 8291 §3.4), indipendente dal codice da provare.
    const sale = c.subarray(0, 16);
    const pubServer = c.subarray(21, 86);
    const condiviso = browser.computeSecret(pubServer);
    const h = (k: Buffer, d: Buffer) => createHmac('sha256', k).update(d).digest();
    const hk = (s: Buffer, i: Buffer, info: string | Buffer, n: number) =>
      h(h(s, i), Buffer.concat([Buffer.from(info), Buffer.from([1])])).subarray(0, n);
    const ikm = hk(
      auth,
      condiviso,
      Buffer.concat([Buffer.from('WebPush: info\0'), browser.getPublicKey(), pubServer]),
      32,
    );
    const cek = hk(sale, ikm, 'Content-Encoding: aes128gcm\0', 16);
    const nonce = hk(sale, ikm, 'Content-Encoding: nonce\0', 12);
    const corpo = c.subarray(86);
    const d = createDecipheriv('aes-128-gcm', cek, nonce);
    d.setAuthTag(corpo.subarray(-16));
    const chiaro = Buffer.concat([d.update(corpo.subarray(0, -16)), d.final()]);
    expect(chiaro.subarray(0, -1).toString()).toBe(testo.toString());
    expect(chiaro.at(-1)).toBe(2);
  });
});

describe('VAPID (RFC 8292)', () => {
  it('JWT ES256 verificabile con la chiave pubblica, aud = origine del servizio push', () => {
    const chiavi = { ...generaChiaviVapid(), contatto: 'mailto:operatore@example.org' };
    const adesso = new Date('2026-12-11T10:00:00Z');
    const intestazione = autorizzazioneVapid(
      'https://fcm.googleapis.com/fcm/send/abc',
      chiavi,
      adesso,
    );
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(intestazione) ?? [];
    expect(k).toBe(chiavi.pubblica);
    const [h, p, firma] = (jwt ?? '').split('.');
    expect(JSON.parse(b(h ?? '').toString())).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(b(p ?? '').toString())).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: Math.floor(adesso.getTime() / 1000) + 12 * 3600,
      sub: 'mailto:operatore@example.org',
    });
    const pub = b(chiavi.pubblica);
    const chiave = createPublicKey({
      format: 'jwk',
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: pub.subarray(1, 33).toString('base64url'),
        y: pub.subarray(33).toString('base64url'),
      },
    });
    expect(
      verify(
        'sha256',
        Buffer.from(`${h ?? ''}.${p ?? ''}`),
        { key: chiave, dsaEncoding: 'ieee-p1363' },
        b(firma ?? ''),
      ),
    ).toBe(true);
  });
});
