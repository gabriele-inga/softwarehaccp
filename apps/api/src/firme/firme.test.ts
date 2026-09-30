/** Firma elettronica semplice (F-035) su PostgreSQL reale: password, hash, verifica, append-only. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;
const PASSWORD = 'una-password-lunga-1';

describe('firme', () => {
  it('password obbligatoria; contenuto modificato ⇒ verifica fallita; audit; append-only', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const nc = (
      await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Frigo rotto' })
    ).json<{ id: string }>();
    const corpo = { entitaTipo: 'non_conformita', entitaId: nc.id, azione: 'chiude' };

    const errata = await chiama('POST', `${t}/firme`, amministratore, { ...corpo, password: 'x' });
    expect(errata.statusCode).toBe(403);
    expect(codiceErrore(errata)).toBe('RIAUTENTICAZIONE_FALLITA');

    const res = await chiama('POST', `${t}/firme`, amministratore, {
      ...corpo,
      password: PASSWORD,
    });
    expect(res.statusCode).toBe(201);
    const firma = res.json<{ id: string; hashContenuto: string; metodo: string }>();
    expect(firma.hashContenuto).toMatch(/^[0-9a-f]{64}$/);
    expect(firma.metodo).toBe('conferma_autenticata');
    const verifica = async () =>
      (await chiama('GET', `${t}/firme/${firma.id}/verifica`, amministratore)).json<{
        valida: boolean;
      }>().valida;
    expect(await verifica()).toBe(true);
    // Un passaggio di stato non tocca il contenuto firmato; una modifica sì.
    await chiama('POST', `${t}/nc/${nc.id}/transizioni`, amministratore, { a: 'in_trattamento' });
    expect(await verifica()).toBe(true);
    await chiama('PATCH', `${t}/nc/${nc.id}`, amministratore, { causa: 'Cambiata dopo la firma' });
    expect(await verifica()).toBe(false);

    const [voce] = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${nc.id} and azione = 'firma'`;
    expect(voce?.azione).toBe('firma');
    const permessi = await admin<{ privilege_type: string }[]>`
      select privilege_type from information_schema.role_table_grants
      where grantee = 'app_user' and table_name = 'firma' order by 1`;
    expect(permessi.map((p) => p.privilege_type)).toEqual(['INSERT', 'SELECT']);

    // Isolamento: un'altra azienda non verifica né firma; una sede fuori ambito è 404.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/firme/${firma.id}/verifica`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${altra.t}/firme`, altra.amministratore, {
          ...corpo,
          password: PASSWORD,
        })
      ).statusCode,
    ).toBe(404);
    const dipendenteS2 = await membro('dipendente', [s2]);
    expect(
      (await chiama('POST', `${t}/firme`, dipendenteS2, { ...corpo, password: PASSWORD }))
        .statusCode,
    ).toBe(404);
  });
});
