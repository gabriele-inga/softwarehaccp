/** Sedi e locali (F-018) su PostgreSQL reale: limite del piano, permessi, ambito, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF } from '../../test/app-test.js';

const { app, admin, chiudi } = creaAppTest();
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
      email: `s-${randomUUID()}@esempio.test`,
      password: 'una-password-lunga-1',
      nome: 'S',
    },
  });
  const id = res.json<{ utente: { id: string } }>().utente.id;
  return { id, cookie: cookieDi(res) };
}

const chiama = (
  metodo: 'GET' | 'POST' | 'PATCH' | 'PUT',
  url: string,
  u: Utente,
  payload?: object,
) =>
  app.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: { cookie: u.cookie, ...(metodo === 'GET' ? {} : CSRF) },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });

async function azienda(): Promise<{ tenantId: string; amministratore: Utente }> {
  const amministratore = await utente();
  const res = await chiama('POST', '/tenant', amministratore, { ragioneSociale: 'Trattoria' });
  return { tenantId: res.json<{ id: string }>().id, amministratore };
}

async function membro(tenantId: string, ruolo: string, sedi: string[] | '*'): Promise<Utente> {
  const u = await utente();
  const id = randomUUID();
  await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
    values (${id}, ${u.id}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'})`;
  if (sedi !== '*') {
    for (const s of sedi) {
      await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${id}, ${s})`;
    }
  }
  return u;
}

const codice = (res: { json: <T>() => T }) =>
  res.json<{ errore: { codice: string } }>().errore.codice;

async function nuovaSede(tenantId: string, u: Utente, nome: string) {
  const res = await chiama('POST', `/t/${tenantId}/sedi`, u, {
    nome,
    cap: '20100',
    provincia: 'mi',
  });
  return res;
}

describe('sedi', () => {
  it('limite del piano: base ⇒ una sede attiva; archiviando se ne crea un’altra', async () => {
    const { tenantId, amministratore } = await azienda();
    const prima = await nuovaSede(tenantId, amministratore, 'Via Roma');
    expect(prima.statusCode).toBe(201);
    expect(prima.json()).toMatchObject({
      nome: 'Via Roma',
      cap: '20100',
      provincia: 'MI',
      archiviata: false,
    });

    const oltre = await nuovaSede(tenantId, amministratore, 'Via Milano');
    expect(oltre.statusCode).toBe(422);
    expect(oltre.json()).toMatchObject({
      errore: { codice: 'LIMITE_PIANO', dettagli: { massimo: 1 } },
    });

    const id = prima.json<{ id: string }>().id;
    expect(
      (await chiama('POST', `/t/${tenantId}/sedi/${id}/archivia`, amministratore)).json(),
    ).toMatchObject({
      archiviata: true,
    });
    const seconda = await nuovaSede(tenantId, amministratore, 'Via Milano');
    expect(seconda.statusCode).toBe(201);
    const ripristino = await chiama('POST', `/t/${tenantId}/sedi/${id}/ripristina`, amministratore);
    expect(codice(ripristino)).toBe('LIMITE_PIANO');

    await admin`update tenant set piano = 'pro' where id = ${tenantId}`;
    expect(
      (await chiama('POST', `/t/${tenantId}/sedi/${id}/ripristina`, amministratore)).statusCode,
    ).toBe(200);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_tipo = 'sede' order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'archivia', 'crea', 'ripristina']);
  });

  it('permessi e ambito: Responsabile legge, Dipendente vede solo nome della propria sede', async () => {
    const { tenantId, amministratore } = await azienda();
    await admin`update tenant set piano = 'pro' where id = ${tenantId}`;
    const a = (await nuovaSede(tenantId, amministratore, 'Sede A')).json<{ id: string }>().id;
    const b = (await nuovaSede(tenantId, amministratore, 'Sede B')).json<{ id: string }>().id;
    const responsabile = await membro(tenantId, 'responsabile_haccp', '*');
    const dipendente = await membro(tenantId, 'dipendente', [a]);

    expect(codice(await nuovaSede(tenantId, responsabile, 'Sede C'))).toBe('PERMESSO_NEGATO');
    expect(
      (await chiama('PATCH', `/t/${tenantId}/sedi/${a}`, responsabile, { nome: 'X' })).statusCode,
    ).toBe(403);
    const elenco = await chiama('GET', `/t/${tenantId}/sedi`, responsabile);
    expect(
      elenco
        .json<{ sedi: { nome: string; cap: string | null }[] }>()
        .sedi.map((s) => [s.nome, s.cap]),
    ).toEqual([
      ['Sede A', '20100'],
      ['Sede B', '20100'],
    ]);

    const perDipendente = await chiama('GET', `/t/${tenantId}/sedi`, dipendente);
    expect(perDipendente.json()).toEqual({
      sedi: [expect.objectContaining({ id: a, nome: 'Sede A', cap: null, indirizzo: null })],
    });
    expect((await chiama('GET', `/t/${tenantId}/sedi/${b}`, dipendente)).statusCode).toBe(404);
    expect((await chiama('GET', `/t/${tenantId}/sedi/${b}/locali`, dipendente)).statusCode).toBe(
      404,
    );

    const altro = await azienda();
    expect((await chiama('GET', `/t/${tenantId}/sedi/${a}`, altro.amministratore)).statusCode).toBe(
      404,
    );
    expect(
      (await chiama('GET', `/t/${altro.tenantId}/sedi/${a}`, altro.amministratore)).statusCode,
    ).toBe(404);
  });

  it('modifica con prima/dopo nell’audit; dati non validi ⇒ 400', async () => {
    const { tenantId, amministratore } = await azienda();
    const id = (await nuovaSede(tenantId, amministratore, 'Via Roma')).json<{ id: string }>().id;
    const ok = await chiama('PATCH', `/t/${tenantId}/sedi/${id}`, amministratore, {
      telefono: '02 1234567',
    });
    expect(ok.json()).toMatchObject({ telefono: '02 1234567' });
    const [voce] = await admin<{ prima: unknown; dopo: unknown }[]>`
      select prima, dopo from audit_log where entita_id = ${id} and azione = 'modifica'`;
    expect(voce).toEqual({ prima: { telefono: null }, dopo: { telefono: '02 1234567' } });
    expect(
      (await chiama('PATCH', `/t/${tenantId}/sedi/${id}`, amministratore, { cap: '123' }))
        .statusCode,
    ).toBe(400);
  });
});

describe('locali', () => {
  it('creazione, rinomina, ordine e archiviazione; il Consulente può gestirli', async () => {
    const { tenantId, amministratore } = await azienda();
    const sedeId = (await nuovaSede(tenantId, amministratore, 'Via Roma')).json<{ id: string }>()
      .id;
    const consulente = await membro(tenantId, 'consulente', '*');
    const base = `/t/${tenantId}/sedi/${sedeId}/locali`;
    const ids: string[] = [];
    for (const nome of ['Cucina', 'Sala', 'Magazzino']) {
      const res = await chiama('POST', base, consulente, { nome });
      expect(res.statusCode).toBe(201);
      ids.push(res.json<{ id: string }>().id);
    }
    const [cucina, sala, magazzino] = ids as [string, string, string];
    await chiama('PATCH', `${base}/${sala}`, consulente, { nome: 'Sala da pranzo' });
    const riordinati = await chiama('PUT', `${base}/ordine`, consulente, {
      ids: [magazzino, cucina, sala],
    });
    expect(riordinati.json<{ locali: { nome: string }[] }>().locali.map((l) => l.nome)).toEqual([
      'Magazzino',
      'Cucina',
      'Sala da pranzo',
    ]);
    expect(codice(await chiama('PUT', `${base}/ordine`, consulente, { ids: [cucina] }))).toBe(
      'ORDINE_NON_VALIDO',
    );
    await chiama('PATCH', `${base}/${magazzino}`, consulente, { archiviato: true });
    expect(
      (await chiama('GET', base, consulente))
        .json<{ locali: { nome: string }[] }>()
        .locali.map((l) => l.nome),
    ).toEqual(['Cucina', 'Sala da pranzo']);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_tipo = 'locale' order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual([
      'crea',
      'crea',
      'crea',
      'modifica',
      'riordina',
      'modifica',
    ]);

    const dipendente = await membro(tenantId, 'dipendente', [sedeId]);
    expect((await chiama('POST', base, dipendente, { nome: 'Bagno' })).statusCode).toBe(403);
    expect((await chiama('GET', base, dipendente)).statusCode).toBe(200);
  });

  it('F-411: nome già usato nella sede, anche con maiuscole o spazi diversi', async () => {
    const { tenantId, amministratore } = await azienda();
    await admin`update tenant set piano = 'pro' where id = ${tenantId}`;
    const nuova = async (nome: string) =>
      (await nuovaSede(tenantId, amministratore, nome)).json<{ id: string }>().id;
    const sedeId = await nuova('Via Verdi');
    const altraSede = await nuova('Via Bianchi');
    const base = `/t/${tenantId}/sedi/${sedeId}/locali`;
    const crea = (nome: string, b = base) => chiama('POST', b, amministratore, { nome });
    const lab = await crea('Laboratorio');
    expect(lab.statusCode).toBe(201);
    for (const nome of ['laboratorio', ' LABORATORIO ', 'Laboratorio']) {
      const doppio = await crea(nome);
      expect(doppio.statusCode, nome).toBe(409);
      expect(codice(doppio)).toBe('NOME_DUPLICATO');
    }
    // In un'altra sede lo stesso nome va bene.
    expect((await crea('Laboratorio', `/t/${tenantId}/sedi/${altraSede}/locali`)).statusCode).toBe(
      201,
    );
    const sala = (await crea('Sala')).json<{ id: string }>().id;
    const modifica = (id: string, corpo: object) =>
      chiama('PATCH', `${base}/${id}`, amministratore, corpo);
    expect(codice(await modifica(sala, { nome: 'laboratorio ' }))).toBe('NOME_DUPLICATO');
    expect((await modifica(sala, { nome: 'SALA' })).statusCode).toBe(200);
    // Un locale archiviato libera il nome; il ripristino è rifiutato se il nome è stato ripreso.
    const labId = lab.json<{ id: string }>().id;
    expect((await modifica(labId, { archiviato: true })).statusCode).toBe(200);
    expect((await crea('LABORATORIO')).statusCode).toBe(201);
    expect(codice(await modifica(labId, { archiviato: false }))).toBe('NOME_DUPLICATO');
    // Due invii insieme con nomi «uguali»: ne passa uno solo.
    const insieme = await Promise.all([crea('Magazzino'), crea('magazzino')]);
    expect(insieme.map((r) => r.statusCode).sort()).toEqual([201, 409]);
  });
});
