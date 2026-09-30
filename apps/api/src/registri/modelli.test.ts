/** Modelli di registro (F-026) su PostgreSQL reale: template, versioni, permessi, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF, dueFattoriGiaAttiva } from '../../test/app-test.js';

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
      email: `m-${randomUUID()}@esempio.test`,
      password: 'una-password-lunga-1',
      nome: 'M',
    },
  });
  const id = res.json<{ utente: { id: string } }>().utente.id;
  await dueFattoriGiaAttiva(admin, id);
  return { id, cookie: cookieDi(res) };
}

const chiama = (metodo: 'GET' | 'POST' | 'PATCH', url: string, u: Utente, payload?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: { cookie: u.cookie, ...(metodo === 'GET' ? {} : CSRF) },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });

async function azienda() {
  const amministratore = await utente();
  const res = await chiama('POST', '/tenant', amministratore, { ragioneSociale: 'Trattoria' });
  const tenantId = res.json<{ id: string }>().id;
  const membro = async (ruolo: string) => {
    const u = await utente();
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${u.id}, ${tenantId}, ${ruolo}, 'attivo', true)`;
    return u;
  };
  return { tenantId, amministratore, membro };
}

describe('modelli di registro', () => {
  it('copia da template, nuova versione modificando i campi, audit', async () => {
    const { tenantId, membro } = await azienda();
    const consulente = await membro('consulente');
    const template = await chiama('GET', `/t/${tenantId}/template-registro`, consulente);
    expect(
      template.json<{ template: { codice: string }[] }>().template.map((t) => t.codice),
    ).toContain('temperatura');

    const copia = await chiama('POST', `/t/${tenantId}/modelli-registro/da-template`, consulente, {
      codice: 'temperatura',
      nome: 'Temperature frigo',
    });
    expect(copia.statusCode).toBe(201);
    const modello = copia.json<{ id: string; campi: object[]; versione: number }>();
    expect(modello).toMatchObject({
      nome: 'Temperature frigo',
      template: 'temperatura',
      versione: 1,
    });

    const campi = [
      ...modello.campi,
      { chiave: 'sonda', etichetta: 'Sonda usata', tipo: 'testo', obbligatorio: false },
    ];
    const modifica = await chiama(
      'PATCH',
      `/t/${tenantId}/modelli-registro/${modello.id}`,
      consulente,
      { campi },
    );
    expect(modifica.json()).toMatchObject({ versione: 2, campi });
    const soloNome = await chiama(
      'PATCH',
      `/t/${tenantId}/modelli-registro/${modello.id}`,
      consulente,
      { nome: 'Frigo' },
    );
    expect(soloNome.json()).toMatchObject({ versione: 2, nome: 'Frigo' });

    const voci = await admin<{ azione: string; dopo: Record<string, unknown> }[]>`
      select azione, dopo from audit_log where entita_id = ${modello.id} order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica', 'modifica']);
    expect(voci[1]?.dopo).toMatchObject({ versione: 2 });
    expect(voci[2]?.dopo).toEqual({ nome: 'Frigo' });
  });

  it('modello personalizzato: campi validati', async () => {
    const { tenantId, amministratore } = await azienda();
    const ok = await chiama('POST', `/t/${tenantId}/modelli-registro`, amministratore, {
      nome: 'Controllo lavastoviglie',
      tipo: 'personalizzato',
      campi: [
        {
          chiave: 'temperatura_lavaggio',
          etichetta: 'Temperatura lavaggio',
          tipo: 'numero',
          unita: '°C',
          obbligatorio: true,
        },
        {
          chiave: 'esito',
          etichetta: 'Esito visivo',
          tipo: 'scelta_singola',
          opzioni: ['Pulito', 'Da ripetere'],
          obbligatorio: true,
        },
      ],
    });
    expect(ok.statusCode).toBe(201);
    const errato = await chiama('POST', `/t/${tenantId}/modelli-registro`, amministratore, {
      nome: 'X',
      tipo: 'personalizzato',
      campi: [{ chiave: 'A B', etichetta: 'x', tipo: 'numero', obbligatorio: true }],
    });
    expect(errato.statusCode).toBe(400);
  });

  it('permessi: Responsabile legge ma non crea, Dipendente non legge; altro tenant 404', async () => {
    const { tenantId, amministratore, membro } = await azienda();
    const id = (
      await chiama('POST', `/t/${tenantId}/modelli-registro/da-template`, amministratore, {
        codice: 'pulizia',
      })
    ).json<{ id: string }>().id;
    const responsabile = await membro('responsabile_haccp');
    const dipendente = await membro('dipendente');
    expect((await chiama('GET', `/t/${tenantId}/modelli-registro`, responsabile)).statusCode).toBe(
      200,
    );
    expect(
      (
        await chiama('POST', `/t/${tenantId}/modelli-registro/da-template`, responsabile, {
          codice: 'pulizia',
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (await chiama('PATCH', `/t/${tenantId}/modelli-registro/${id}`, responsabile, { nome: 'X' }))
        .statusCode,
    ).toBe(403);
    expect((await chiama('GET', `/t/${tenantId}/modelli-registro`, dipendente)).statusCode).toBe(
      403,
    );

    const altra = await azienda();
    expect(
      (await chiama('GET', `/t/${altra.tenantId}/modelli-registro/${id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PATCH', `/t/${altra.tenantId}/modelli-registro/${id}`, altra.amministratore, {
          nome: 'X',
        })
      ).statusCode,
    ).toBe(404);
  });
});
