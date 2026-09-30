/** Anagrafica azienda (F-017) su PostgreSQL reale: creazione, permessi, audit, logo. */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF, dueFattoriGiaAttiva } from '../../test/app-test.js';

const { app, admin, archivio, chiudi } = creaAppTest();
afterAll(chiudi);

interface Utente {
  id: string;
  cookie: string;
}

async function utente(): Promise<Utente> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/registrazione',
    headers: CSRF,
    payload: {
      email: `a-${randomUUID()}@esempio.test`,
      password: 'una-password-lunga-1',
      nome: 'A',
    },
  });
  expect(res.statusCode).toBe(201);
  const id = res.json<{ utente: { id: string } }>().utente.id;
  await dueFattoriGiaAttiva(admin, id);
  return { id, cookie: cookieDi(res) };
}

const richiesta = (metodo: 'GET' | 'POST' | 'PATCH', url: string, u?: Utente, payload?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: { ...(u ? { cookie: u.cookie } : {}), ...(metodo === 'GET' ? {} : CSRF) },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });

async function creaAzienda(u: Utente, dati: object = { ragioneSociale: 'Trattoria' }) {
  const res = await richiesta('POST', '/tenant', u, dati);
  expect(res.statusCode).toBe(201);
  return res.json<{ id: string }>().id;
}

async function membro(u: Utente, tenantId: string, ruolo: string) {
  await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_al)
    values (${u.id}, ${tenantId}, ${ruolo}, 'attivo', true,
      ${ruolo === 'auditor' ? new Date(Date.now() + 86_400_000) : null})`;
}

const codice = (res: { json: <T>() => T }) =>
  res.json<{ errore: { codice: string } }>().errore.codice;

describe('creazione azienda', () => {
  it('chi crea diventa Amministratore; creazione nell’audit', async () => {
    expect(
      (await richiesta('POST', '/tenant', undefined, { ragioneSociale: 'X' })).statusCode,
    ).toBe(401);
    const u = await utente();
    const res = await richiesta('POST', '/tenant', u, {
      ragioneSociale: ' Trattoria da Esempio ',
      piva: '01234567897',
      codiceFiscale: '',
      tipologiaAttivita: 'Ristorante',
    });
    expect(res.statusCode).toBe(201);
    const azienda = res.json<{ id: string }>();
    expect(azienda).toMatchObject({
      ragioneSociale: 'Trattoria da Esempio',
      piva: '01234567897',
      codiceFiscale: null,
      stato: 'prova',
    });
    const me = (await richiesta('GET', '/me', u)).json<{
      membership: { tenantId: string; ruolo: string }[];
    }>();
    expect(me.membership).toEqual([
      expect.objectContaining({ tenantId: azienda.id, ruolo: 'admin' }),
    ]);
    const [voce] = await admin<{ azione: string; utente_id: string }[]>`
      select azione, utente_id from audit_log where tenant_id = ${azienda.id} and entita_tipo = 'azienda'`;
    expect(voce).toEqual({ azione: 'crea', utente_id: u.id });
  });

  it('P.IVA e CF controllati formalmente ⇒ 400 con l’errore sul campo', async () => {
    const u = await utente();
    const res = await richiesta('POST', '/tenant', u, {
      ragioneSociale: 'Bar',
      piva: '12345678901',
      codiceFiscale: 'RSSMRA85T10A562A',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({
      errore: {
        codice: 'VALIDAZIONE',
        dettagli: {
          piva: ['Partita IVA non valida (11 cifre)'],
          codiceFiscale: ['Codice fiscale non valido'],
        },
      },
    });
  });
});

describe('lettura e modifica', () => {
  it('solo anagrafica:gestione modifica (Amministratore sì, Consulente no); prima/dopo nell’audit', async () => {
    const amministratore = await utente();
    const tenantId = await creaAzienda(amministratore);
    const consulente = await utente();
    const responsabile = await utente();
    const dipendente = await utente();
    await membro(consulente, tenantId, 'consulente');
    await membro(responsabile, tenantId, 'responsabile_haccp');
    await membro(dipendente, tenantId, 'dipendente');

    const patch = (u: Utente, dati: object) =>
      richiesta('PATCH', `/t/${tenantId}/azienda`, u, dati);
    const negato = await patch(consulente, { ragioneSociale: 'Altro' });
    expect(negato.statusCode).toBe(403);
    expect(codice(negato)).toBe('PERMESSO_NEGATO');
    expect((await patch(responsabile, { ragioneSociale: 'Altro' })).statusCode).toBe(403);

    const ok = await patch(amministratore, {
      ragioneSociale: 'Trattoria da Esempio',
      piva: '00743110157',
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({
      ragioneSociale: 'Trattoria da Esempio',
      piva: '00743110157',
    });
    const voci = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'azienda' order by progressivo`;
    expect(voci.at(-1)).toEqual({
      azione: 'modifica',
      prima: { ragioneSociale: 'Trattoria', piva: null },
      dopo: { ragioneSociale: 'Trattoria da Esempio', piva: '00743110157' },
    });

    // Lettura: Responsabile e Consulente sì, Dipendente no (anagrafica: nessuno).
    expect((await richiesta('GET', `/t/${tenantId}/azienda`, responsabile)).statusCode).toBe(200);
    expect((await richiesta('GET', `/t/${tenantId}/azienda`, consulente)).statusCode).toBe(200);
    expect((await richiesta('GET', `/t/${tenantId}/azienda`, dipendente)).statusCode).toBe(403);
  });

  it('azienda di un altro ⇒ 404', async () => {
    const a = await utente();
    const b = await utente();
    const tenantA = await creaAzienda(a);
    await creaAzienda(b);
    expect((await richiesta('GET', `/t/${tenantA}/azienda`, b)).statusCode).toBe(404);
    expect(
      (await richiesta('PATCH', `/t/${tenantA}/azienda`, b, { ragioneSociale: 'X' })).statusCode,
    ).toBe(404);
  });

  it('logo: solo un’immagine caricata dello stesso tenant', async () => {
    const u = await utente();
    const tenantId = await creaAzienda(u);
    async function carica(mime: string, contenuto: Buffer): Promise<string> {
      const avvio = await richiesta('POST', `/t/${tenantId}/file/upload-url`, u, {
        nome: 'logo',
        mime,
        dimensione: contenuto.length,
        sha256: createHash('sha256').update(contenuto).digest('hex'),
        funzionalita: 'anagrafica',
        sedeId: null,
      });
      const { fileId, url, headers } = avvio.json<{
        fileId: string;
        url: string;
        headers: Record<string, string>;
      }>();
      archivio.carica(url, headers, contenuto);
      expect(
        (await richiesta('POST', `/t/${tenantId}/file/${fileId}/conferma`, u)).statusCode,
      ).toBe(200);
      return fileId;
    }
    const png = await carica(
      'image/png',
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]),
    );
    const pdf = await carica('application/pdf', Buffer.from('%PDF-1.7 x'));

    const ok = await richiesta('PATCH', `/t/${tenantId}/azienda`, u, { logoFileId: png });
    expect(ok.json()).toMatchObject({ logoFileId: png });
    const noPdf = await richiesta('PATCH', `/t/${tenantId}/azienda`, u, { logoFileId: pdf });
    expect(noPdf.statusCode).toBe(422);
    expect(codice(noPdf)).toBe('LOGO_NON_VALIDO');
    const altro = await richiesta('PATCH', `/t/${tenantId}/azienda`, u, {
      logoFileId: randomUUID(),
    });
    expect(altro.statusCode).toBe(422);
    expect(
      (await richiesta('PATCH', `/t/${tenantId}/azienda`, u, { logoFileId: null })).json(),
    ).toMatchObject({
      logoFileId: null,
    });
  });
});
