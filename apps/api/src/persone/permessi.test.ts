/** Permessi configurabili (F-021): override che riducono e ampliano, tetto del ruolo, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('permessi configurabili', () => {
  it('ampliano e riducono entro il tetto, per tutte le sedi o per una; audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const idMembership = async (u: Utente) =>
      (
        await admin<{ id: string }[]>`
          select id from membership where utente_id = ${u.id} and tenant_id = ${tenantId}`
      )[0]?.id ?? '';
    const salva = (u: Utente, membroId: string, override: object[]) =>
      chiama('PUT', `${t}/membri/${membroId}/permessi`, u, { override });

    // Amplia: il Dipendente (anagrafica: nessuno) legge l'anagrafica.
    const dipendente = await membro('dipendente', [s1, s2]);
    const md = await idMembership(dipendente);
    expect((await chiama('GET', `${t}/fornitori`, dipendente)).statusCode).toBe(403);
    let res = await salva(amministratore, md, [
      { sedeId: null, funzionalita: 'anagrafica', livello: 'lettura', approvazione: false },
    ]);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      ruolo: 'dipendente',
      predefiniti: { anagrafica: { livello: 'nessuno' } },
      tetti: { anagrafica: { livello: 'scrittura' } },
      override: [{ funzionalita: 'anagrafica', livello: 'lettura' }],
    });
    expect((await chiama('GET', `${t}/fornitori`, dipendente)).statusCode).toBe(200);
    // Oltre il tetto del ruolo: 422.
    res = await salva(amministratore, md, [
      { sedeId: null, funzionalita: 'anagrafica', livello: 'gestione', approvazione: false },
    ]);
    expect(codiceErrore(res)).toBe('OLTRE_TETTO');
    res = await salva(amministratore, md, [
      { sedeId: null, funzionalita: 'registri', livello: 'scrittura', approvazione: true },
    ]);
    expect(codiceErrore(res)).toBe('OLTRE_TETTO');

    // Riduce per una sola sede: la Consulente non vede più i documenti della sede 1.
    const consulente = await membro('consulente', [s1, s2]);
    const mc = await idMembership(consulente);
    await salva(amministratore, mc, [
      { sedeId: s1, funzionalita: 'documenti', livello: 'nessuno', approvazione: false },
    ]);
    expect((await chiama('GET', `${t}/documenti?sede=${s1}`, consulente)).statusCode).toBe(403);
    expect((await chiama('GET', `${t}/documenti?sede=${s2}`, consulente)).statusCode).toBe(200);

    // Chi concede non dà più di quanto ha: un secondo Amministratore ridotto sui registri.
    const admin2 = await membro('admin', '*');
    await salva(amministratore, await idMembership(admin2), [
      { sedeId: null, funzionalita: 'registri', livello: 'lettura', approvazione: false },
    ]);
    res = await salva(admin2, md, [
      { sedeId: null, funzionalita: 'registri', livello: 'scrittura', approvazione: false },
    ]);
    expect(codiceErrore(res)).toBe('OLTRE_PROPRI_PERMESSI');

    // Mai sulla propria membership; solo chi gestisce gli utenti; altra azienda: 404.
    expect(codiceErrore(await salva(amministratore, await idMembership(amministratore), []))).toBe(
      'AUTO_MODIFICA',
    );
    expect((await salva(consulente, md, [])).statusCode).toBe(403);
    const altra = await azienda();
    expect(
      (
        await chiama('PUT', `${altra.t}/membri/${md}/permessi`, altra.amministratore, {
          override: [],
        })
      ).statusCode,
    ).toBe(404);
    // Sede di un'altra azienda: rifiutata.
    expect(
      codiceErrore(
        await salva(amministratore, md, [
          { sedeId: altra.s1, funzionalita: 'nc', livello: 'lettura', approvazione: false },
        ]),
      ),
    ).toBe('SEDE_NON_VALIDA');

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'membership' and entita_id = ${md}
        and azione = 'permessi'`;
    expect(voci).toHaveLength(1);
    // Il GET restituisce gli override salvati.
    expect(
      (await chiama('GET', `${t}/membri/${mc}/permessi`, amministratore)).json(),
    ).toMatchObject({ override: [{ sedeId: s1, funzionalita: 'documenti', livello: 'nessuno' }] });
  });
});
