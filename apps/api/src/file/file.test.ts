/** File (F-012) su PostgreSQL reale: due fasi, controlli sul contenuto, permessi, audit. */
import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../test/app-test.js';
import { SCADENZA_URL_SECONDI } from './rotte.js';

const { app, admin, archivio, chiudi } = creaAppTest();
afterAll(chiudi);

const PASSWORD = 'una-password-lunga-1';
const A = randomUUID();
const B = randomUUID();
const SEDE_A1 = randomUUID();
const SEDE_A2 = randomUUID();

// Contenuti minimi riconoscibili dai primi byte.
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('foto di prova')]);
const PDF = Buffer.from('%PDF-1.7\nun documento di prova');
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

async function utente(): Promise<{ id: string; cookie: string }> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/registrazione',
    headers: CSRF,
    payload: { email: `f-${randomUUID()}@esempio.test`, password: PASSWORD, nome: 'Prova' },
  });
  expect(res.statusCode).toBe(201);
  const id = res.json<{ utente: { id: string } }>().utente.id;
  return { id, cookie: cookieDi(res) };
}

async function membro(utenteId: string, tenantId: string, ruolo: string, sedi: string[] | '*') {
  const id = randomUUID();
  await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
    values (${id}, ${utenteId}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'})`;
  if (sedi !== '*') {
    for (const s of sedi) {
      await admin`insert into membership_sede (tenant_id, membership_id, sede_id)
        values (${tenantId}, ${id}, ${s})`;
    }
  }
}

let adminA: { id: string; cookie: string };
let adminB: { id: string; cookie: string };
let dipendenteA2: { id: string; cookie: string };

beforeAll(async () => {
  await admin`insert into tenant (id, ragione_sociale) values (${A}, 'A'), (${B}, 'B')`;
  await admin`insert into sede (id, tenant_id, nome) values (${SEDE_A1}, ${A}, 'A1'), (${SEDE_A2}, ${A}, 'A2')`;
  adminA = await utente();
  adminB = await utente();
  dipendenteA2 = await utente();
  await membro(adminA.id, A, 'admin', '*');
  await membro(adminB.id, B, 'admin', '*');
  await membro(dipendenteA2.id, A, 'dipendente', [SEDE_A2]);
});

function richiesta(
  metodo: 'GET' | 'POST',
  tenantId: string,
  percorso: string,
  cookie: string,
  payload?: object,
) {
  return app.inject({
    method: metodo,
    url: `/api/v1/t/${tenantId}${percorso}`,
    headers: { cookie, ...(metodo === 'POST' ? CSRF : {}) },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });
}

interface Dichiarato {
  contenuto: Buffer;
  mime?: string;
  funzionalita?: string;
  sedeId?: string | null;
  sha256?: string;
  dimensione?: number;
}

/** Prima fase: restituisce id, url e header del PUT. */
async function avvia(chi: { cookie: string }, d: Dichiarato, tenantId = A) {
  const res = await richiesta('POST', tenantId, '/file/upload-url', chi.cookie, {
    nome: 'Foto frigo 1.jpg',
    mime: d.mime ?? 'image/jpeg',
    dimensione: d.dimensione ?? d.contenuto.length,
    sha256: d.sha256 ?? sha(d.contenuto),
    funzionalita: d.funzionalita ?? 'registri',
    sedeId: d.sedeId === undefined ? SEDE_A1 : d.sedeId,
  });
  return res;
}

/** Caricamento completo (le due fasi + il PUT); restituisce l'id del file confermato. */
async function caricaFile(chi: { cookie: string }, d: Dichiarato): Promise<string> {
  const res = await avvia(chi, d);
  expect(res.statusCode).toBe(201);
  const { fileId, url, headers } = res.json<{
    fileId: string;
    url: string;
    headers: Record<string, string>;
  }>();
  archivio.carica(url, headers, d.contenuto);
  const conferma = await richiesta('POST', A, `/file/${fileId}/conferma`, chi.cookie);
  expect(conferma.statusCode).toBe(200);
  return fileId;
}

async function eventiAudit(fileId: string): Promise<{ azione: string; utente_id: string }[]> {
  return admin<{ azione: string; utente_id: string }[]>`
    select azione, utente_id from audit_log where entita_tipo = 'file' and entita_id = ${fileId}
    order by progressivo`;
}

describe('caricamento in due fasi', () => {
  it('URL firmato ≤ 5 min, conferma verificata, download firmato; tutto nell’audit', async () => {
    const res = await avvia(adminA, { contenuto: JPEG });
    expect(res.statusCode).toBe(201);
    const corpo = res.json<{
      fileId: string;
      url: string;
      headers: Record<string, string>;
      scadeIl: string;
    }>();
    expect(Date.parse(corpo.scadeIl) - Date.now()).toBeLessThanOrEqual(SCADENZA_URL_SECONDI * 1000);
    expect(SCADENZA_URL_SECONDI).toBeLessThanOrEqual(300);
    expect(corpo.headers).toEqual({ 'content-type': 'image/jpeg' });
    // Il content-type è firmato: un PUT con un altro tipo viene rifiutato dallo storage.
    expect(() => {
      archivio.carica(corpo.url, { 'content-type': 'text/html' }, JPEG);
    }).toThrow();
    archivio.carica(corpo.url, corpo.headers, JPEG);

    const conferma = await richiesta('POST', A, `/file/${corpo.fileId}/conferma`, adminA.cookie);
    expect(conferma.statusCode).toBe(200);
    expect(conferma.json()).toMatchObject({
      id: corpo.fileId,
      sedeId: SEDE_A1,
      nome: 'Foto frigo 1.jpg',
      mime: 'image/jpeg',
      dimensione: JPEG.length,
      sha256: sha(JPEG),
    });
    expect(
      (await richiesta('POST', A, `/file/${corpo.fileId}/conferma`, adminA.cookie)).statusCode,
    ).toBe(409);

    const download = await richiesta('GET', A, `/file/${corpo.fileId}/download`, adminA.cookie);
    expect(download.statusCode).toBe(200);
    const scaricato = archivio.scarica(download.json<{ url: string }>().url);
    expect(scaricato.dati.equals(JPEG)).toBe(true);
    expect(scaricato.disposizione).toBe('Foto frigo 1.jpg');

    expect(await eventiAudit(corpo.fileId)).toEqual([
      { azione: 'carica', utente_id: adminA.id },
      { azione: 'scarica', utente_id: adminA.id },
    ]);
  });

  it('tipo non ammesso ⇒ 400, nessuna riga creata', async () => {
    for (const mime of ['image/svg+xml', 'text/html', 'application/x-msdownload']) {
      const res = await avvia(adminA, { contenuto: JPEG, mime });
      expect(res.statusCode).toBe(400);
      expect(res.json<{ errore: { codice: string } }>().errore.codice).toBe('TIPO_NON_AMMESSO');
    }
    // F-174: Word solo nell'archivio documenti.
    const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const word = await avvia(adminA, { contenuto: JPEG, mime: docx });
    expect(word.json<{ errore: { codice: string } }>().errore.codice).toBe('TIPO_NON_AMMESSO');
    const troppo = await avvia(adminA, { contenuto: JPEG, dimensione: 2 * 1024 * 1024 });
    expect(troppo.json<{ errore: { codice: string } }>().errore.codice).toBe('FILE_TROPPO_GRANDE');
  });

  it('contenuto diverso dal dichiarato (tipo, impronta, dimensione) ⇒ 422 e caricamento scartato', async () => {
    const casi: { dichiarato: Dichiarato; inviato: Buffer }[] = [
      // Un PDF rinominato in .jpg: i primi byte non sono di un JPEG.
      { dichiarato: { contenuto: PDF, mime: 'image/jpeg' }, inviato: PDF },
      { dichiarato: { contenuto: JPEG, sha256: sha(PDF) }, inviato: JPEG },
      { dichiarato: { contenuto: JPEG }, inviato: Buffer.concat([JPEG, Buffer.from('x')]) },
    ];
    for (const { dichiarato, inviato } of casi) {
      const res = await avvia(adminA, dichiarato);
      expect(res.statusCode).toBe(201);
      const { fileId, url, headers } = res.json<{
        fileId: string;
        url: string;
        headers: Record<string, string>;
      }>();
      archivio.carica(url, headers, inviato);
      const conferma = await richiesta('POST', A, `/file/${fileId}/conferma`, adminA.cookie);
      expect(conferma.statusCode).toBe(422);
      expect(conferma.json<{ errore: { codice: string } }>().errore.codice).toBe('FILE_NON_VALIDO');
      const [riga] = await admin`select 1 from file where id = ${fileId}`;
      expect(riga).toBeUndefined();
      expect([...archivio.oggetti.keys()].some((k) => k.endsWith(fileId))).toBe(false);
      expect(await eventiAudit(fileId)).toEqual([]);
    }
  });

  it('conferma prima del PUT ⇒ 422, poi si può completare', async () => {
    const res = await avvia(adminA, {
      contenuto: PDF,
      mime: 'application/pdf',
      funzionalita: 'documenti',
      sedeId: null,
    });
    const { fileId, url, headers } = res.json<{
      fileId: string;
      url: string;
      headers: Record<string, string>;
    }>();
    const presto = await richiesta('POST', A, `/file/${fileId}/conferma`, adminA.cookie);
    expect(presto.statusCode).toBe(422);
    expect(presto.json<{ errore: { codice: string } }>().errore.codice).toBe('FILE_NON_CARICATO');
    archivio.carica(url, headers, PDF);
    expect((await richiesta('POST', A, `/file/${fileId}/conferma`, adminA.cookie)).statusCode).toBe(
      200,
    );
  });

  it('solo chi ha avviato il caricamento lo conferma; un file in attesa non si scarica', async () => {
    const res = await avvia(adminA, { contenuto: JPEG, sedeId: SEDE_A2 });
    const { fileId, url, headers } = res.json<{
      fileId: string;
      url: string;
      headers: Record<string, string>;
    }>();
    archivio.carica(url, headers, JPEG);
    expect((await richiesta('GET', A, `/file/${fileId}/download`, adminA.cookie)).statusCode).toBe(
      404,
    );
    expect(
      (await richiesta('POST', A, `/file/${fileId}/conferma`, dipendenteA2.cookie)).statusCode,
    ).toBe(404);
  });
});

describe('isolamento e permessi', () => {
  it('un file di un altro tenant non è scaricabile (404)', async () => {
    const fileId = await caricaFile(adminA, { contenuto: JPEG });
    for (const [tenantId, chi] of [
      [B, adminB],
      [A, adminB],
    ] as const) {
      const res = await richiesta('GET', tenantId, `/file/${fileId}/download`, chi.cookie);
      expect(res.statusCode).toBe(404);
      expect((await richiesta('GET', tenantId, `/file/${fileId}`, chi.cookie)).statusCode).toBe(
        404,
      );
    }
    expect((await eventiAudit(fileId)).map((e) => e.azione)).toEqual(['carica']);
  });

  it('sede fuori ambito ⇒ 404; funzionalità non consentita ⇒ 403', async () => {
    const diA1 = await caricaFile(adminA, { contenuto: JPEG, sedeId: SEDE_A1 });
    expect(
      (await richiesta('GET', A, `/file/${diA1}/download`, dipendenteA2.cookie)).statusCode,
    ).toBe(404);

    const diA2 = await caricaFile(adminA, { contenuto: JPEG, sedeId: SEDE_A2 });
    expect(
      (await richiesta('GET', A, `/file/${diA2}/download`, dipendenteA2.cookie)).statusCode,
    ).toBe(200);

    const anagrafica = await caricaFile(adminA, {
      contenuto: PDF,
      mime: 'application/pdf',
      funzionalita: 'anagrafica',
      sedeId: null,
    });
    const negato = await richiesta('GET', A, `/file/${anagrafica}/download`, dipendenteA2.cookie);
    expect(negato.statusCode).toBe(403);

    // Il dipendente legge i documenti ma non li carica.
    const upload = await avvia(dipendenteA2, {
      contenuto: PDF,
      mime: 'application/pdf',
      funzionalita: 'documenti',
      sedeId: SEDE_A2,
    });
    expect(upload.statusCode).toBe(403);
    // Registri nella propria sede sì, nella sede non in ambito no.
    expect((await avvia(dipendenteA2, { contenuto: JPEG, sedeId: SEDE_A2 })).statusCode).toBe(201);
    expect((await avvia(dipendenteA2, { contenuto: JPEG, sedeId: SEDE_A1 })).statusCode).toBe(404);
  });

  it('senza sessione ⇒ 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${A}/file/${randomUUID()}/download`,
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('anteprima nel visualizzatore (F-237)', () => {
  const anteprima = (tenantId: string, fileId: string, chi: { cookie: string }) =>
    richiesta('GET', tenantId, `/file/${fileId}/download?scopo=anteprima`, chi.cookie);

  it('stesso URL firmato (allegato), evento `anteprima` nell’audit distinto da `scarica`', async () => {
    const fileId = await caricaFile(adminA, { contenuto: PDF, mime: 'application/pdf' });
    const res = await anteprima(A, fileId, adminA);
    expect(res.statusCode).toBe(200);
    const letto = archivio.scarica(res.json<{ url: string }>().url);
    expect(letto.dati.equals(PDF)).toBe(true);
    // Il contenuto si legge con fetch: la risposta resta un allegato (mai inline).
    expect(letto.disposizione).toBe('Foto frigo 1.jpg');
    expect(
      (await richiesta('GET', A, `/file/${fileId}/download?scopo=scarica`, adminA.cookie))
        .statusCode,
    ).toBe(200);
    expect((await eventiAudit(fileId)).map((e) => e.azione)).toEqual([
      'carica',
      'anteprima',
      'scarica',
    ]);
  });

  it('stessi permessi e isolamento dello scaricamento', async () => {
    const diA1 = await caricaFile(adminA, { contenuto: JPEG, sedeId: SEDE_A1 });
    expect((await anteprima(B, diA1, adminB)).statusCode).toBe(404);
    expect((await anteprima(A, diA1, adminB)).statusCode).toBe(404);
    expect((await anteprima(A, diA1, dipendenteA2)).statusCode).toBe(404);
    const anagrafica = await caricaFile(adminA, {
      contenuto: PDF,
      mime: 'application/pdf',
      funzionalita: 'anagrafica',
      sedeId: null,
    });
    expect((await anteprima(A, anagrafica, dipendenteA2)).statusCode).toBe(403);
    expect((await anteprima(A, randomUUID(), adminA)).statusCode).toBe(404);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: `/api/v1/t/${A}/file/${diA1}/download?scopo=anteprima`,
        })
      ).statusCode,
    ).toBe(401);
    // Scopo sconosciuto (es. un tentativo di risposta inline) ⇒ 400.
    expect(
      (await richiesta('GET', A, `/file/${diA1}/download?scopo=inline`, adminA.cookie)).statusCode,
    ).toBe(400);
    expect((await eventiAudit(diA1)).map((e) => e.azione)).toEqual(['carica']);
  });

  it('antivirus: in attesa o con scansione non riuscita ⇒ 409 (scaricabile), infetto ⇒ 422', async () => {
    const fileId = await caricaFile(adminA, { contenuto: JPEG });
    for (const stato of ['in_attesa', 'errore']) {
      await admin`update file set stato_scansione = ${stato} where id = ${fileId}`;
      const res = await anteprima(A, fileId, adminA);
      expect(res.statusCode).toBe(409);
      expect(res.json<{ errore: { codice: string } }>().errore.codice).toBe('FILE_NON_VERIFICATO');
      // Lo scaricamento esplicito resta possibile come prima (F-100).
      expect(
        (await richiesta('GET', A, `/file/${fileId}/download`, adminA.cookie)).statusCode,
      ).toBe(200);
    }
    await admin`update file set stato_scansione = 'infetto' where id = ${fileId}`;
    const infetto = await anteprima(A, fileId, adminA);
    expect(infetto.statusCode).toBe(422);
    expect(infetto.json<{ errore: { codice: string } }>().errore.codice).toBe('FILE_INFETTO');
    await admin`update file set stato_scansione = 'pulito' where id = ${fileId}`;
    expect((await anteprima(A, fileId, adminA)).statusCode).toBe(200);
    expect((await eventiAudit(fileId)).map((e) => e.azione)).toEqual([
      'carica',
      'scarica',
      'scarica',
      'anteprima',
    ]);
  });
});
