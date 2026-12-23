/** Dati personali (F-080): solo i propri, in tutte le aziende, senza segreti. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dati {
  utente: { id: string; email: string };
  accessi: { azione: string }[];
  aziende: { tenantId: string; registrazioni: { punto: string }[]; firme: unknown[] }[];
}

describe('dati personali', () => {
  it('account, accessi e registrazioni proprie in ogni azienda; nessun dato altrui né segreto', async () => {
    const a = await azienda();
    const b = await azienda();
    const giulia = await a.membro('responsabile_haccp', '*', 'Giulia');
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${giulia.id}, ${b.tenantId}, 'dipendente', 'attivo', true)`;
    await admin`update membership set pin_hash = 'pin-segreto-123' where utente_id = ${giulia.id}`;
    const modello = (
      await chiama('POST', `${a.t}/modelli-registro/da-template`, a.amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: limite usato solo per la prova.
    const punto = (
      await chiama('POST', `${a.t}/sedi/${a.s1}/punti-controllo`, a.amministratore, {
        nome: 'Frigo',
        modelloId: modello,
        limiti: { temperatura: { max: 4 } },
        frequenza: { tipo: 'a_evento' },
      })
    ).json<{ id: string }>().id;
    const registra = (u: typeof giulia) =>
      chiama('POST', `${a.t}/sedi/${a.s1}/registrazioni`, u, {
        id: randomUUID(),
        puntoId: punto,
        eseguitaIl: new Date().toISOString(),
        valori: { temperatura: 3 },
      });
    expect((await registra(giulia)).statusCode).toBe(201);
    expect((await registra(a.amministratore)).statusCode).toBe(201);

    const res = await chiama('GET', '/me/dati-personali', giulia);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="dati-personali-/);
    const d = res.json<Dati>();
    expect(d.utente.id).toBe(giulia.id);
    expect(d.accessi.map((x) => x.azione)).toContain('registrazione');
    expect(d.aziende.map((x) => x.tenantId).sort()).toEqual([a.tenantId, b.tenantId].sort());
    const inA = d.aziende.find((x) => x.tenantId === a.tenantId);
    expect(inA?.registrazioni.map((r) => r.punto)).toEqual(['Frigo']);
    expect(d.aziende.find((x) => x.tenantId === b.tenantId)?.registrazioni).toEqual([]);
    expect(res.body).not.toContain(a.amministratore.id);
    expect(res.body).not.toMatch(/pin-segreto|password|token/i);

    expect(
      (await appTest.app.inject({ method: 'GET', url: '/api/v1/me/dati-personali' })).statusCode,
    ).toBe(401);
  });

  it('F-124: i miei accessi senza tentativi falliti né eventi altrui, dispositivo leggibile', async () => {
    const { amministratore, membro } = await azienda();
    const giulia = await membro('responsabile_haccp', '*', 'Giulia');
    const [u] = await admin<{ email: string }[]>`select email from utente where id = ${giulia.id}`;
    const fallito = await appTest.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { 'x-requested-with': 'haccp', 'user-agent': 'Attaccante/1.0' },
      payload: { email: u?.email ?? '', password: 'sbagliata-sbagliata' },
    });
    expect(fallito.statusCode).toBe(401);
    const res = await chiama('GET', '/me/accessi', giulia);
    expect(res.statusCode).toBe(200);
    const accessi = res.json<{ accessi: { azione: string; dispositivo: string | null }[] }>()
      .accessi;
    // F-406: il primo accesso è quello del link di conferma (più recente in cima).
    expect(accessi.map((a) => a.azione)).toEqual(['login', 'registrazione']);
    expect(res.body).not.toContain('Attaccante');
    expect(res.body).not.toContain(amministratore.id);
    expect(
      (await appTest.app.inject({ method: 'GET', url: '/api/v1/me/accessi' })).statusCode,
    ).toBe(401);
  });
});
