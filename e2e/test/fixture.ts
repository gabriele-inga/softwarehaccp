/**
 * Fixture E2E (F-014): utenti creati con l'api reale (registrazione); aziende e membership
 * direttamente nel DB finché non esiste la rotta di creazione (F-017/F-020).
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  test as base,
  expect,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { creaDb, SCHEMA_CODA, smistaNotifiche, UTENTE_SISTEMA, withTenant } from '@haccp/db';
import postgres from 'postgres';
import type { DatiDemo } from '@haccp/demo/dati';
import { FILE_DEMO, FILE_STATO, type StatoDb } from '../ambiente.js';

export const PASSWORD = 'una-password-lunga-e2e';
const CSRF = { 'x-requested-with': 'haccp' };

export interface UtenteE2E {
  id: string;
  email: string;
  password: string;
  /** Cookie di sessione della registrazione, per preparare dati via api. */
  cookie: string;
}

function cookieDi(headers: { name: string; value: string }[]): string {
  return headers
    .filter((h) => h.name.toLowerCase() === 'set-cookie')
    .map((h) => h.value.split(';')[0] ?? '')
    .join('; ');
}

/** Dati demo caricati dal launcher (F-136). */
export function datiDemo(): DatiDemo {
  return JSON.parse(readFileSync(FILE_DEMO, 'utf8')) as DatiDemo;
}

class Dati {
  private readonly sql: postgres.Sql;

  constructor(private readonly request: APIRequestContext) {
    const stato = JSON.parse(readFileSync(FILE_STATO, 'utf8')) as StatoDb;
    this.sql = postgres(stato.urlAdmin, { max: 1, onnotice: () => undefined });
  }

  /**
   * Utente registrato con l'api reale. F-277: il giro guidato iniziale risulta già visto, come per
   * chi usa il programma da tempo; `giroDaFare` lascia l'utente com'è appena registrato.
   */
  async utente(nome = 'Anna', { giroDaFare = false } = {}): Promise<UtenteE2E> {
    const email = `e2e-${randomUUID().slice(0, 8)}@esempio.it`;
    const reg = await this.request.post('/api/v1/auth/registrazione', {
      headers: CSRF,
      data: { email, password: PASSWORD, nome },
    });
    expect(reg.status()).toBe(201);
    // F-406: si entra solo con l'email confermata; qui la conferma si segna nel DB.
    await this.sql`update utente set email_verificata = true where email = ${email}`;
    const res = await this.request.post('/api/v1/auth/login', {
      headers: CSRF,
      data: { email, password: PASSWORD },
    });
    expect(res.status()).toBe(200);
    const { utente } = (await res.json()) as { utente: { id: string } };
    if (!giroDaFare)
      await this.sql`update utente set giro_iniziale_il = now() where id = ${utente.id}`;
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

  /** F-020: invito con token noto (l'email con il link non parte negli E2E: niente worker). */
  async invito(tenantId: string, email: string, token: string): Promise<void> {
    const hash = createHash('sha256').update(token).digest('hex');
    await this
      .sql`insert into invito (tenant_id, email, ruolo, tutte_le_sedi, token_hash, scade_il, invitato_da)
      select ${tenantId}, ${email}, 'dipendente', true, ${hash}, now() + interval '1 day', id
      from utente where email = 'marco@esempio.it'`;
  }

  /** Id di un punto di controllo dei dati demo (per aprirne la compilazione). */
  async puntoId(nome: string, tenantId: string): Promise<string> {
    const [r] = await this.sql<{ id: string }[]>`
      select id from punto_controllo where tenant_id = ${tenantId} and nome = ${nome}`;
    if (!r) throw new Error(`punto ${nome} non trovato`);
    return r.id;
  }

  /** Un controllo atteso con la finestra aperta ora (per la schermata "Oggi"). */
  async controlloApertoOra(puntoNome: string, tenantId: string): Promise<void> {
    await this
      .sql`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine)
      select tenant_id, sede_id, id, date_trunc('minute', now()) - interval '10 minutes', date_trunc('minute', now()) + interval '50 minutes'
      from punto_controllo where tenant_id = ${tenantId} and nome = ${puntoNome}
      on conflict do nothing`;
  }

  /** F-066: esegue subito lo smistamento delle notifiche del tenant (come il job del worker). */
  async smistaNotifiche(tenantId: string): Promise<void> {
    const stato = JSON.parse(readFileSync(FILE_STATO, 'utf8')) as StatoDb;
    const conn = creaDb(stato.urlAdmin, { max: 1 });
    try {
      await withTenant(conn.db, { tenantId, userId: UTENTE_SISTEMA, sedi: '*' }, (tx) =>
        smistaNotifiche(tx),
      );
    } finally {
      await conn.chiudi();
    }
  }

  /** F-022: dispositivo della sede demo da abbinare con `codice` (come lo crea l'Amministratore). */
  async dispositivoDaAbbinare(tenantId: string, codice: string): Promise<void> {
    await this
      .sql`insert into dispositivo (tenant_id, sede_id, nome, codice_hash, codice_scade_il, creato_da)
      select ${tenantId}, s.id, ${`Tablet ${codice}`},
        ${createHash('sha256').update(codice).digest('hex')}, now() + interval '15 minutes',
        (select id from utente where email = 'marco@esempio.it')
      from sede s where s.tenant_id = ${tenantId} and s.nome = 'Via Roma 1'`;
  }

  /**
   * F-169: controllo mancato di un punto demo (quello che il worker segna a finestra chiusa;
   * negli E2E il worker non gira). Restituisce l'id del controllo.
   */
  async controlloMancato(
    puntoNome: string,
    tenantId: string,
    inizio: Date,
    fine: Date,
  ): Promise<string> {
    const [r] = await this.sql<{ id: string }[]>`
      insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato)
      select p.tenant_id, p.sede_id, p.id, ${inizio}, ${fine}, 'mancato'
      from punto_controllo p where p.tenant_id = ${tenantId} and p.nome = ${puntoNome}
      returning id`;
    return r?.id ?? '';
  }

  /** Una riga di una query di verifica. */
  async riga<T extends object>(sql: string): Promise<T | undefined> {
    const [r] = await this.sql.unsafe<T[]>(sql);
    return r;
  }

  /** F-036: token del QR di un punto demo. */
  async qrToken(puntoNome: string, tenantId: string): Promise<string> {
    const [r] = await this.sql<{ qr_token: string }[]>`
      select qr_token from punto_controllo where tenant_id = ${tenantId} and nome = ${puntoNome}`;
    return r?.qr_token ?? '';
  }

  /** Conteggi per la verifica dell'idempotenza dei dati demo. */
  async conta(sql: string): Promise<number> {
    const [r] = await this.sql.unsafe<{ n: number }[]>(sql);
    return r?.n ?? 0;
  }

  /** F-236: ruoli dell'azienda per cui l'accesso richiede il codice via email. */
  async verificaEmail(tenantId: string, ruoli: string[]): Promise<void> {
    await this.sql`update tenant set ruoli_verifica_email = ${ruoli} where id = ${tenantId}`;
  }

  /**
   * F-236: ultimo codice di accesso inviato all'utente. Negli E2E non c'è il worker: l'email resta
   * nella coda (pg-boss), che qui fa da casella di posta di prova.
   */
  async ultimoCodiceEmail(utenteId: string): Promise<string> {
    const [r] = await this.sql<{ codice: string }[]>`
      select data->'parametri'->>'codice' as codice from ${this.sql(SCHEMA_CODA)}.job
      where name = 'email' and data->>'modello' = 'codice_accesso'
        and data->'destinatario'->>'utenteId' = ${utenteId}
      order by created_on desc limit 1`;
    if (!r) throw new Error('nessun codice di accesso in coda');
    return r.codice;
  }

  chiudi(): Promise<void> {
    return this.sql.end({ timeout: 5 });
  }
}

export const test = base.extend<{ dati: Dati }>({
  // F-083: l'avviso dei cookie tecnici è già stato chiuso (ha il suo test in legale.spec.ts).
  page: async ({ page }, usa) => {
    await page.addInitScript(() => {
      if (!location.pathname.startsWith('/privacy'))
        localStorage.setItem('haccp.cookie.visto', '1');
    });
    await usa(page);
  },
  dati: async ({ request }, usa) => {
    const dati = new Dati(request);
    await usa(dati);
    await dati.chiudi();
  },
});

/**
 * F-270: apre il profilo (una finestra sopra l'azienda) e, su desktop, la sezione indicata: lì se
 * ne vede una alla volta, mentre sul telefono sono una sotto l'altra.
 */
export async function apriProfilo(page: Page, sezione: string): Promise<Locator> {
  await page.goto('/profilo');
  return sezioneProfilo(page, sezione);
}

export async function sezioneProfilo(page: Page, sezione: string): Promise<Locator> {
  const profilo = page.getByRole('dialog', { name: 'Profilo e sicurezza' });
  await expect(profilo).toBeVisible();
  const indice = profilo.getByRole('navigation', { name: 'Sezioni del profilo' });
  if (await indice.isVisible()) await indice.getByRole('button', { name: sezione }).click();
  return profilo;
}

export { expect };
