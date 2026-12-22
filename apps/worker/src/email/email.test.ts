/** Email transazionali (F-009): modelli e invio tramite la coda, con trasporto finto. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import { CODA_EMAIL, schemaJobEmail, type JobEmail } from '@haccp/shared';
import { createTransport } from 'nodemailer';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { avviaWorker, type Worker } from '../worker.js';
import { jobEmail } from './invio.js';
import { collegamento, componiEmail, NOME_PRODOTTO, PIE_DI_PAGINA } from './modelli.js';

const URL_BASE = 'https://app.esempio.it';

describe('modelli email', () => {
  it('compone oggetto, testo e HTML in italiano con il link all’app', () => {
    const e = componiEmail('prova', {}, URL_BASE);
    expect(e.oggetto).toBe(`Email di prova da ${NOME_PRODOTTO}`);
    expect(e.testo).toContain(`Apri l'app: ${URL_BASE}/`);
    expect(e.testo).toContain(PIE_DI_PAGINA);
    expect(e.html).toContain('<html lang="it">');
    expect(e.html).toContain(`href="${URL_BASE}/"`);
    expect(e.html).toContain('non rispondere a questo messaggio');
  });

  it('non contiene diciture di certificazione o di conformità garantita', () => {
    const e = componiEmail('prova', {}, URL_BASE);
    for (const parte of [e.oggetto, e.testo, e.html]) {
      expect(parte).not.toMatch(/certificat|garantit|garantisc/i);
    }
  });

  it('rifiuta parametri non previsti dal modello', () => {
    expect(() => componiEmail('prova', { extra: 'x' }, URL_BASE)).toThrow();
  });

  it('verifica email e reset password: link monouso con il token', () => {
    const token = 'AbC_123-def.456ghi789';
    const v = componiEmail('verifica_email', { token }, URL_BASE);
    expect(v.oggetto).toBe(`Conferma il tuo indirizzo email su ${NOME_PRODOTTO}`);
    expect(v.testo).toContain(`${URL_BASE}/verifica-email?token=${token}`);
    const r = componiEmail('reset_password', { token }, URL_BASE);
    expect(r.oggetto).toBe(`Reimposta la password di ${NOME_PRODOTTO}`);
    expect(r.html).toContain(`href="${URL_BASE}/nuova-password?token=${token}"`);
    expect(r.testo).toContain('una sola volta');
    for (const m of ['verifica_email', 'reset_password'] as const) {
      expect(() => componiEmail(m, { token: 'corto' }, URL_BASE)).toThrow();
      expect(() => componiEmail(m, { token: `${token}"><script>` }, URL_BASE)).toThrow();
      expect(() => componiEmail(m, {}, URL_BASE)).toThrow();
    }
  });

  it('F-402: avviso al titolare di un account esistente, con il link per accedere', () => {
    const e = componiEmail('account_esistente', {}, URL_BASE);
    expect(e.oggetto).toBe(`Hai già un account su ${NOME_PRODOTTO}`);
    expect(e.testo).toContain('Password dimenticata?');
    expect(e.html).toContain(`href="${URL_BASE}/accedi"`);
    expect(() => componiEmail('account_esistente', { token: 'x' }, URL_BASE)).toThrow();
  });

  it('F-236: codice di accesso nel corpo, mai nell’oggetto, senza link', () => {
    const e = componiEmail('codice_accesso', { codice: '048213' }, URL_BASE);
    expect(e.oggetto).toBe(`Codice di accesso a ${NOME_PRODOTTO}`);
    expect(e.oggetto).not.toContain('048213');
    expect(e.testo).toContain('Codice: 048213');
    expect(e.html).toContain('048213');
    expect(e.testo).toContain('10 minuti');
    expect(e.html).not.toContain('<a href');
    for (const codice of ['12345', '1234567', 'abcdef', '12345<']) {
      expect(() => componiEmail('codice_accesso', { codice }, URL_BASE), codice).toThrow();
    }
    expect(() => componiEmail('codice_accesso', {}, URL_BASE)).toThrow();
  });

  it('i link restano sempre dentro l’app', () => {
    expect(collegamento(URL_BASE, '/t/123/registri?x=1')).toBe(`${URL_BASE}/t/123/registri?x=1`);
    for (const p of [
      '//altro.it/x',
      'https://altro.it',
      'javascript:alert(1)',
      '/\\altro.it',
      '',
    ]) {
      expect(() => collegamento(URL_BASE, p), p).toThrow();
    }
  });
});

const { url, urlAdmin } = inject('dbTest');

interface Inviata {
  from: { address: string };
  to: { address: string }[];
  subject: string;
  text: string;
  html: string;
}

let conn: ConnessioneDb;
let admin: postgres.Sql;
let worker: Worker;
const inviate: Inviata[] = [];
const log: { messaggio: string; dati?: Record<string, unknown> }[] = [];
let guasti = 0;

beforeAll(async () => {
  conn = creaDb(url, { max: 4 });
  const u = new URL(urlAdmin);
  u.pathname = new URL(url).pathname;
  admin = postgres(u.toString(), { max: 1, onnotice: () => undefined });
  const json = createTransport({ jsonTransport: true });
  const job = jobEmail({
    mittente: 'veloCCP <noreply@esempio.it>',
    urlBase: URL_BASE,
    trasporto: {
      sendMail: async (m) => {
        if (guasti > 0) {
          guasti -= 1;
          throw new Error('SMTP non raggiungibile');
        }
        const info = await json.sendMail(m);
        inviate.push(JSON.parse(String(info.message)) as Inviata);
        return info;
      },
    },
  });
  expect(job.nome).toBe(CODA_EMAIL);
  worker = await avviaWorker({
    url,
    db: conn.db,
    jobs: [{ ...job, ripetizioni: { volte: 2, ritardoSecondi: 1, ritardoMaxSecondi: 1 } }],
    pollingSecondi: 0.5,
    log: (_, messaggio, dati) => log.push({ messaggio, ...(dati ? { dati } : {}) }),
  });
});

afterAll(async () => {
  await worker.ferma();
  await conn.chiudi();
  await admin.end({ timeout: 5 });
});

async function nuovoUtente(stato: 'attivo' | 'disattivato' = 'attivo') {
  const id = randomUUID();
  const email = `${id}@esempio.test`;
  await admin`insert into utente (id, email, stato) values (${id}, ${email}, ${stato})`;
  return { id, email };
}

async function attendi(condizione: () => boolean, ms = 20_000): Promise<void> {
  const fine = Date.now() + ms;
  while (!condizione()) {
    if (Date.now() > fine) throw new Error('condizione non raggiunta in tempo');
    await new Promise((r) => setTimeout(r, 100));
  }
}

const accoda = async (dati: JobEmail) =>
  worker.accoda(
    jobEmail({
      mittente: 'x <x@x.it>',
      urlBase: URL_BASE,
      trasporto: { sendMail: () => Promise.reject(new Error()) },
    }),
    schemaJobEmail.parse(dati),
  );

describe('invio tramite job', () => {
  it("l'email arriva al destinatario con mittente, oggetto e link corretti", async () => {
    const u = await nuovoUtente();
    await accoda({ modello: 'prova', destinatario: { tipo: 'utente', utenteId: u.id } });
    await attendi(() => inviate.some((m) => m.to.some((d) => d.address === u.email)));
    const m = inviate.find((x) => x.to.some((d) => d.address === u.email));
    expect(m?.from.address).toBe('noreply@esempio.it');
    expect(m?.subject).toBe(`Email di prova da ${NOME_PRODOTTO}`);
    expect(m?.text).toContain(`${URL_BASE}/`);
    expect(m?.html).toContain(`href="${URL_BASE}/"`);
    // L'indirizzo non finisce né nella coda né nel log.
    const [job] = await admin<{ data: unknown }[]>`
      select data from pgboss.job where name = ${CODA_EMAIL} and data->'destinatario'->>'utenteId' = ${u.id}`;
    expect(JSON.stringify(job?.data)).not.toContain(u.email);
    expect(JSON.stringify(log)).not.toContain(u.email);
  });

  it('invito (F-020): all’indirizzo dell’invito solo se ancora valido', async () => {
    const tenantId = randomUUID();
    const u = await nuovoUtente();
    await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, 'Trattoria')`;
    const invito = async (scade: string) => {
      const id = randomUUID();
      await admin`insert into invito (id, tenant_id, email, ruolo, tutte_le_sedi, token_hash, scade_il, invitato_da)
        values (${id}, ${tenantId}, ${`${id}@esempio.test`}, 'dipendente', true, ${id}, now() + ${scade}::interval, ${u.id})`;
      return id;
    };
    const valido = await invito('1 day');
    const parametri = { token: 'AbC_123-def.456ghi789', azienda: 'Trattoria', ruolo: 'Dipendente' };
    await accoda({
      modello: 'invito',
      destinatario: { tipo: 'invito', tenantId, invitoId: valido },
      parametri,
    });
    await attendi(() =>
      inviate.some((m) => m.to.some((d) => d.address === `${valido}@esempio.test`)),
    );
    const m = inviate.find((x) => x.to.some((d) => d.address === `${valido}@esempio.test`));
    expect(m?.subject).toBe(`Invito a Trattoria su ${NOME_PRODOTTO}`);
    expect(m?.text).toContain(`${URL_BASE}/invito?token=${parametri.token}`);

    const scaduto = await invito('-1 minute');
    const prima = inviate.length;
    await accoda({
      modello: 'invito',
      destinatario: { tipo: 'invito', tenantId, invitoId: scaduto },
      parametri,
    });
    await attendi(() =>
      log.some((l) => l.messaggio.startsWith('email non inviata') && l.dati?.invitoId === scaduto),
    );
    expect(inviate.length).toBe(prima);
  });

  it('utente disattivato ⇒ nessun invio', async () => {
    const u = await nuovoUtente('disattivato');
    const prima = inviate.length;
    await accoda({ modello: 'prova', destinatario: { tipo: 'utente', utenteId: u.id } });
    await attendi(() =>
      log.some((l) => l.messaggio.startsWith('email non inviata') && l.dati?.utenteId === u.id),
    );
    expect(inviate.length).toBe(prima);
  });

  it('SMTP guasto ⇒ il job viene ripetuto e l’email parte una sola volta', async () => {
    const u = await nuovoUtente();
    guasti = 1;
    await accoda({ modello: 'prova', destinatario: { tipo: 'utente', utenteId: u.id } });
    await attendi(() => inviate.some((m) => m.to.some((d) => d.address === u.email)));
    await new Promise((r) => setTimeout(r, 1500));
    expect(inviate.filter((m) => m.to.some((d) => d.address === u.email))).toHaveLength(1);
    expect(log.some((l) => l.messaggio === 'job fallito' && l.dati?.coda === CODA_EMAIL)).toBe(
      true,
    );
  });

  it('rifiuta dati non validi all’accodamento', async () => {
    await expect(
      accoda({
        modello: 'sconosciuto' as 'prova',
        destinatario: { tipo: 'utente', utenteId: 'x' },
      }),
    ).rejects.toThrow();
  });
});
