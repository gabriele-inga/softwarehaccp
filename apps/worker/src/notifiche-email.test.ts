/** Notifiche email e digest (F-071) su PostgreSQL reale, con trasporto finto. */
import { randomUUID } from 'node:crypto';
import { creaDb, type ConnessioneDb } from '@haccp/db';
import { createTransport, type Transporter } from 'nodemailer';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { ContestoJob, DefinizioneJob } from './coda.js';
import { componiDigest, VOCI_DIGEST_MAX } from './email/modelli.js';
import {
  jobDigest,
  jobNotificheEmail,
  NOME_DIGEST,
  NOME_DIGEST_UTENTE,
  NOME_NOTIFICHE_EMAIL_TENANT,
} from './notifiche-email.js';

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

interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}
function trasportoFinto(fallisci = () => false) {
  const inviate: Mail[] = [];
  const json = createTransport({ jsonTransport: true });
  const trasporto: Pick<Transporter, 'sendMail'> = {
    sendMail: async (m) => {
      if (fallisci()) throw new Error('SMTP non raggiungibile');
      inviate.push(m as Mail);
      return json.sendMail(m);
    },
  };
  return { inviate, trasporto };
}
const URL_BASE = 'https://app.esempio.test';

function contesto(accodati: { dati: unknown }[] = []): ContestoJob {
  return {
    id: randomUUID(),
    ripetizione: 0,
    db: conn.db,
    log: () => undefined,
    accoda: (_def, dati) => {
      accodati.push({ dati });
      return Promise.resolve(randomUUID());
    },
  };
}

async function notificaPer(tenantId: string, utente: string, titolo: string) {
  const [n] = await admin<{ id: string }[]>`
    insert into notifica (tenant_id, utente_id, evento, titolo, corpo, link, chiave_dedup)
    values (${tenantId}, ${utente}, 'nc.aperta', ${titolo}, 'Corpo riservato: temperatura 9 °C',
      ${`/t/${tenantId}/nc`}, ${randomUUID()})
    returning id`;
  return n?.id ?? '';
}

async function tenantConUtente(ragione = 'Trattoria') {
  const tenantId = randomUUID();
  const utente = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${tenantId}, ${ragione})`;
  await admin`insert into utente (id, email) values (${utente}, ${`${utente}@esempio.test`})`;
  await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
    values (${utente}, ${tenantId}, 'responsabile_haccp', 'attivo', true)`;
  return { tenantId, utente };
}

describe('notifiche-email', () => {
  it('invia solo titolo e link; errore ⇒ ritento con backoff; destinatario disattivato ⇒ annullata', async () => {
    const { tenantId, utente } = await tenantConUtente();
    const n = await notificaPer(tenantId, utente, 'Fuori limite: Frigo carni');
    await admin`insert into notifica_invio (tenant_id, notifica_id) values (${tenantId}, ${n})`;
    let guasto = true;
    const { inviate, trasporto } = trasportoFinto(() => guasto);
    const esegui = (adesso: Date) => {
      const job = jobNotificheEmail(
        { trasporto, mittente: 'm@esempio.test', urlBase: URL_BASE },
        () => adesso,
      ).find((j) => j.nome === NOME_NOTIFICHE_EMAIL_TENANT) as DefinizioneJob<{ tenantId: string }>;
      return job.esegui({ tenantId }, contesto());
    };
    const t0 = new Date();
    await esegui(t0);
    const stato = async () =>
      (
        await admin<{ stato: string; tentativi: number; errore: string | null }[]>`
          select stato, tentativi, errore from notifica_invio where tenant_id = ${tenantId}`
      )[0];
    expect(await stato()).toEqual({
      stato: 'in_coda',
      tentativi: 1,
      errore: 'SMTP non raggiungibile',
    });
    guasto = false;
    // Dentro l'attesa del backoff (1 minuto) non si ritenta.
    await esegui(new Date(t0.getTime() + 30_000));
    expect(inviate).toHaveLength(0);
    await esegui(new Date(t0.getTime() + 61_000));
    expect(await stato()).toMatchObject({ stato: 'inviata', tentativi: 2 });
    expect(inviate).toHaveLength(1);
    const [m] = inviate;
    expect(m?.to).toBe(`${utente}@esempio.test`);
    expect(m?.subject).toContain('Fuori limite: Frigo carni');
    expect(m?.text).toContain(`${URL_BASE}/t/${tenantId}/nc`);
    expect(m?.text).not.toContain('Corpo riservato');
    expect(m?.html).not.toContain('Corpo riservato');
    // Già inviata: nessun nuovo invio.
    await esegui(new Date(t0.getTime() + 3_600_000));
    expect(inviate).toHaveLength(1);

    const n2 = await notificaPer(tenantId, utente, 'Altro');
    await admin`insert into notifica_invio (tenant_id, notifica_id) values (${tenantId}, ${n2})`;
    await admin`update utente set stato = 'disattivato' where id = ${utente}`;
    await esegui(new Date(t0.getTime() + 3_600_000));
    const [annullato] = await admin<{ stato: string }[]>`
      select stato from notifica_invio where notifica_id = ${n2}`;
    expect(annullato?.stato).toBe('annullata');
  });

  it('digest: uno per utente e giorno all’ora scelta, più aziende, solo titoli, link di disiscrizione', async () => {
    const a = await tenantConUtente('Trattoria');
    const b = randomUUID();
    await admin`insert into tenant (id, ragione_sociale) values (${b}, 'Pizzeria')`;
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${a.utente}, ${b}, 'consulente', 'attivo', true)`;
    await notificaPer(a.tenantId, a.utente, 'NC aperta: frigo');
    await notificaPer(b, a.utente, 'NC aperta: forno');
    // ESEMPIO – ora del digest scelta solo per la prova (07:00 a Roma = 05:00Z in ottobre).
    await admin`insert into impostazione_digest (utente_id, ora) values (${a.utente}, 7)`;
    const { inviate, trasporto } = trasportoFinto();
    const opzioni = { trasporto, mittente: 'm@esempio.test', urlBase: URL_BASE };
    const pianifica = (adesso: Date) => {
      const accodati: { dati: unknown }[] = [];
      const job = jobDigest(opzioni, () => adesso).find(
        (j) => j.nome === NOME_DIGEST,
      ) as DefinizioneJob<Record<string, never>>;
      return job.esegui({}, contesto(accodati)).then(() => accodati.map((x) => x.dati));
    };
    const perUtente = jobDigest(opzioni).find(
      (j) => j.nome === NOME_DIGEST_UTENTE,
    ) as DefinizioneJob<{
      utenteId: string;
      giorno: string;
    }>;
    expect(
      (await pianifica(new Date('2026-10-05T09:00:00Z'))).filter(
        (d) => (d as { utenteId: string }).utenteId === a.utente,
      ),
    ).toEqual([]);
    const accodati = (await pianifica(new Date('2026-10-05T05:10:00Z'))).filter(
      (d) => (d as { utenteId: string }).utenteId === a.utente,
    );
    expect(accodati).toEqual([{ utenteId: a.utente, giorno: '2026-10-05' }]);
    await perUtente.esegui({ utenteId: a.utente, giorno: '2026-10-05' }, contesto());
    await perUtente.esegui({ utenteId: a.utente, giorno: '2026-10-05' }, contesto());
    expect(inviate).toHaveLength(1);
    const [m] = inviate;
    expect(m?.text).toContain('Pizzeria: 1 notifica non letta');
    expect(m?.text).toContain('• NC aperta: frigo');
    expect(m?.text).not.toContain('Corpo riservato');
    const [d] = await admin<{ token: string; ultimo: string }[]>`
      select token_disiscrizione as token, ultimo_invio::text as ultimo from impostazione_digest
      where utente_id = ${a.utente}`;
    expect(d?.ultimo).toBe('2026-10-05');
    expect(m?.text).toContain(`${URL_BASE}/disiscrizione-digest?token=${d?.token ?? ''}`);
    // Già incluse: il giorno dopo nessun digest senza nuove notifiche.
    expect(
      (await pianifica(new Date('2026-10-06T05:10:00Z'))).filter(
        (x) => (x as { utenteId: string }).utenteId === a.utente,
      ),
    ).toEqual([]);
  });

  it('digest: invio fallito ⇒ nulla segnato, il job si ripete', async () => {
    const a = await tenantConUtente();
    await notificaPer(a.tenantId, a.utente, 'NC aperta');
    const { trasporto } = trasportoFinto(() => true);
    const job = jobDigest({ trasporto, mittente: 'm@esempio.test', urlBase: URL_BASE }).find(
      (j) => j.nome === NOME_DIGEST_UTENTE,
    ) as DefinizioneJob<{ utenteId: string; giorno: string }>;
    await expect(
      job.esegui({ utenteId: a.utente, giorno: '2026-10-05' }, contesto()),
    ).rejects.toThrow();
    const righe =
      await admin`select 1 from notifica where utente_id = ${a.utente} and in_digest_il is not null`;
    expect(righe).toHaveLength(0);
  });

  it('modello del digest: al massimo VOCI_DIGEST_MAX titoli per azienda', () => {
    const voci = Array.from({ length: VOCI_DIGEST_MAX + 3 }, (_, i) => ({
      azienda: 'A',
      titolo: `N${String(i)}`,
    }));
    const e = componiDigest(voci, 'a'.repeat(64), URL_BASE);
    expect(e.testo).toContain('… e altre 3');
    expect(e.html).toContain('Non ricevere più il riepilogo');
  });
});
