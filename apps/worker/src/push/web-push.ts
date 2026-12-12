/**
 * Web Push senza dipendenze (F-094, corsia B): cifratura del messaggio `aes128gcm` (RFC 8291,
 * RFC 8188) e firma VAPID (RFC 8292) con `node:crypto`. Provati con i valori intermedi
 * dell'appendice A di RFC 8291.
 */
import {
  createCipheriv,
  createECDH,
  createHmac,
  createPrivateKey,
  randomBytes,
  sign,
  type KeyObject,
} from 'node:crypto';

/** Dimensione del record (RFC 8188): un solo record per messaggio. */
const DIMENSIONE_RECORD = 4096;
/** Massimo del testo in chiaro: record meno delimitatore (1) e tag GCM (16). */
export const MASSIMO_MESSAGGIO_PUSH = DIMENSIONE_RECORD - 17;

const hmac = (chiave: Buffer, dati: Buffer) => createHmac('sha256', chiave).update(dati).digest();
/** HKDF-SHA256 con un solo blocco di uscita (≤ 32 byte, RFC 5869). */
function hkdf(salt: Buffer, ikm: Buffer, info: Buffer, lunghezza: number): Buffer {
  return hmac(hmac(salt, ikm), Buffer.concat([info, Buffer.from([1])])).subarray(0, lunghezza);
}

export interface ChiaviBrowser {
  /** Chiave pubblica P-256 del browser, non compressa (65 byte, base64url). */
  p256dh: string;
  /** Segreto di autenticazione del browser (16 byte, base64url). */
  auth: string;
}

/**
 * Cifra `messaggio` per il browser. `prova` fissa chiave effimera e sale (solo nei test con i
 * valori dell'RFC): in produzione sono casuali a ogni messaggio.
 */
export function cifraMessaggio(
  messaggio: Buffer,
  browser: ChiaviBrowser,
  prova?: { chiavePrivata: Buffer; sale: Buffer },
): Buffer {
  if (messaggio.length > MASSIMO_MESSAGGIO_PUSH) throw new Error('messaggio push troppo lungo');
  const pubblicaBrowser = Buffer.from(browser.p256dh, 'base64url');
  const segreto = Buffer.from(browser.auth, 'base64url');
  if (pubblicaBrowser.length !== 65 || pubblicaBrowser[0] !== 4 || segreto.length !== 16)
    throw new Error('chiavi del browser non valide');
  const ecdh = createECDH('prime256v1');
  if (prova) ecdh.setPrivateKey(prova.chiavePrivata);
  else ecdh.generateKeys();
  const pubblicaServer = ecdh.getPublicKey();
  const condiviso = ecdh.computeSecret(pubblicaBrowser);
  const infoChiave = Buffer.concat([
    Buffer.from('WebPush: info\0'),
    pubblicaBrowser,
    pubblicaServer,
  ]);
  const ikm = hkdf(segreto, condiviso, infoChiave, 32);
  const sale = prova?.sale ?? randomBytes(16);
  const cek = hkdf(sale, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(sale, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const intestazione = Buffer.alloc(21);
  sale.copy(intestazione, 0);
  intestazione.writeUInt32BE(DIMENSIONE_RECORD, 16);
  intestazione.writeUInt8(pubblicaServer.length, 20);
  const cifrario = createCipheriv('aes-128-gcm', cek, nonce);
  const corpo = Buffer.concat([
    cifrario.update(Buffer.concat([messaggio, Buffer.from([2])])),
    cifrario.final(),
    cifrario.getAuthTag(),
  ]);
  return Buffer.concat([intestazione, pubblicaServer, corpo]);
}

export interface ChiaviVapid {
  /** Chiave pubblica P-256 non compressa (65 byte, base64url): la stessa data al browser. */
  pubblica: string;
  /** Chiave privata P-256 (32 byte, base64url). */
  privata: string;
  /** Contatto dell'operatore (`mailto:` o `https:`), RFC 8292 §2.1. */
  contatto: string;
}

function chiavePrivata(v: ChiaviVapid): KeyObject {
  const pub = Buffer.from(v.pubblica, 'base64url');
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('chiave pubblica VAPID non valida');
  return createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: v.privata,
      x: pub.subarray(1, 33).toString('base64url'),
      y: pub.subarray(33).toString('base64url'),
    },
  });
}

/**
 * Intestazione `Authorization` VAPID (RFC 8292): JWT ES256 con `aud` = origine del servizio
 * push, scadenza a 12 ore (massimo 24) e il contatto dell'operatore.
 */
export function autorizzazioneVapid(endpoint: string, v: ChiaviVapid, adesso: Date): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const dati = `${b64({ typ: 'JWT', alg: 'ES256' })}.${b64({
    aud: new URL(endpoint).origin,
    exp: Math.floor(adesso.getTime() / 1000) + 12 * 3600,
    sub: v.contatto,
  })}`;
  const firma = sign('sha256', Buffer.from(dati), {
    key: chiavePrivata(v),
    dsaEncoding: 'ieee-p1363',
  });
  return `vapid t=${dati}.${firma.toString('base64url')}, k=${v.pubblica}`;
}

/** Nuova coppia di chiavi VAPID (sviluppo e demo; in produzione si generano una volta). */
export function generaChiaviVapid(): { pubblica: string; privata: string } {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    pubblica: ecdh.getPublicKey().toString('base64url'),
    privata: ecdh.getPrivateKey().toString('base64url'),
  };
}

export type EsitoPush = 'consegnato' | 'scaduta' | { errore: string };

/**
 * Invia un messaggio cifrato al servizio push. 201/202: consegnato; 404/410: iscrizione non più
 * valida (da cancellare); altro: errore da ritentare.
 */
export async function inviaPush(
  iscrizione: ChiaviBrowser & { endpoint: string },
  messaggio: Buffer,
  vapid: ChiaviVapid,
  adesso: Date,
  invia: typeof fetch = fetch,
): Promise<EsitoPush> {
  const risposta = await invia(iscrizione.endpoint, {
    method: 'POST',
    headers: {
      authorization: autorizzazioneVapid(iscrizione.endpoint, vapid, adesso),
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      // Le notifiche HACCP restano utili per un giorno; poi le trova nel centro notifiche.
      ttl: '86400',
      urgency: 'normal',
    },
    body: cifraMessaggio(messaggio, iscrizione),
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (risposta.status === 201 || risposta.status === 202) return 'consegnato';
  if (risposta.status === 404 || risposta.status === 410) return 'scaduta';
  return { errore: `servizio push: HTTP ${String(risposta.status)}` };
}
