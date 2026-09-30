/**
 * Fixture E2E (F-014): utenti creati con l'api reale (registrazione, attivazione 2FA); aziende
 * e membership direttamente nel DB finché non esiste la rotta di creazione (F-017/F-020).
 */
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test as base, expect, type APIRequestContext } from '@playwright/test';
import postgres from 'postgres';
import { FILE_STATO, type StatoDb } from '../ambiente.js';

export const PASSWORD = 'una-password-lunga-e2e';
const CSRF = { 'x-requested-with': 'haccp' };

export interface UtenteE2E {
  id: string;
  email: string;
  password: string;
  /** Cookie di sessione della registrazione, per preparare dati via api. */
  cookie: string;
}

/** Codice TOTP corrente (RFC 6238, SHA-1, 30 s, 6 cifre) da un segreto in base32. */
export function codiceTotp(segretoBase32: string, adessoMs = Date.now()): string {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bit = '';
  for (const c of segretoBase32.replace(/\s/g, '')) {
    bit += alfabeto.indexOf(c).toString(2).padStart(5, '0');
  }
  const chiave = Buffer.from(bit.match(/.{8}/g)?.map((b) => parseInt(b, 2)) ?? []);
  const contatore = Buffer.alloc(8);
  contatore.writeBigUInt64BE(BigInt(Math.floor(adessoMs / 30_000)));
  const h = createHmac('sha1', chiave).update(contatore).digest();
  const o = (h[h.length - 1] ?? 0) & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

function cookieDi(headers: { name: string; value: string }[]): string {
  return headers
    .filter((h) => h.name.toLowerCase() === 'set-cookie')
    .map((h) => h.value.split(';')[0] ?? '')
    .join('; ');
}

class Dati {
  private readonly sql: postgres.Sql;

  constructor(private readonly request: APIRequestContext) {
    const stato = JSON.parse(readFileSync(FILE_STATO, 'utf8')) as StatoDb;
    this.sql = postgres(stato.urlAdmin, { max: 1, onnotice: () => undefined });
  }

  async utente(nome = 'Anna'): Promise<UtenteE2E> {
    const email = `e2e-${randomUUID().slice(0, 8)}@esempio.it`;
    const res = await this.request.post('/api/v1/auth/registrazione', {
      headers: CSRF,
      data: { email, password: PASSWORD, nome },
    });
    expect(res.status()).toBe(201);
    const { utente } = (await res.json()) as { utente: { id: string } };
    return { id: utente.id, email, password: PASSWORD, cookie: cookieDi(res.headersArray()) };
  }

  /** Azienda con una sede; `membri` con il rispettivo ruolo su tutte le sedi. */
  async azienda(membri: { utente: UtenteE2E; ruolo: string }[]): Promise<string> {
    const tenantId = randomUUID();
    await this
      .sql`insert into tenant (id, ragione_sociale, stato) values (${tenantId}, 'Trattoria E2E', 'attivo')`;
    await this.sql`insert into sede (tenant_id, nome) values (${tenantId}, 'Sede principale')`;
    for (const { utente, ruolo } of membri) {
      await this.sql`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${utente.id}, ${tenantId}, ${ruolo}, 'attivo', true)`;
    }
    return tenantId;
  }

  /** Attiva la 2FA con l'api reale; restituisce il segreto per calcolare i codici. */
  async attivaDueFattori(u: UtenteE2E): Promise<string> {
    const avvio = await this.request.post('/api/v1/auth/2fa/attiva', {
      headers: { ...CSRF, cookie: u.cookie },
    });
    expect(avvio.status()).toBe(200);
    const { segreto } = (await avvio.json()) as { segreto: string };
    const conferma = await this.request.post('/api/v1/auth/2fa/conferma', {
      headers: { ...CSRF, cookie: u.cookie },
      data: { codice: codiceTotp(segreto) },
    });
    expect(conferma.status()).toBe(200);
    return segreto;
  }

  chiudi(): Promise<void> {
    return this.sql.end({ timeout: 5 });
  }
}

export const test = base.extend<{ dati: Dati }>({
  dati: async ({ request }, usa) => {
    const dati = new Dati(request);
    await usa(dati);
    await dati.chiudi();
  },
});

export { expect };
