/** Preferenze delle notifiche e disiscrizione dal digest (F-071). */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest, CSRF } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, utente } = scenario(appTest);

describe('preferenze delle notifiche', () => {
  it('predefinite, salvataggio, solo le proprie; disiscrizione pubblica dal token', async () => {
    const u = await utente('Giulia');
    const altro = await utente('Marco');
    expect((await chiama('GET', '/me/preferenze-notifiche', u)).json()).toEqual({
      digest: { attivo: true, ora: 18 },
      spente: [],
    });
    const salvate = await chiama('PUT', '/me/preferenze-notifiche', u, {
      digest: { attivo: true, ora: 7 },
      spente: [
        { evento: 'nc.aperta', canale: 'email' },
        { evento: 'nc.aperta', canale: 'email' },
        { evento: 'controllo.mancato', canale: 'digest' },
      ],
    });
    expect(salvate.statusCode).toBe(200);
    expect(salvate.json<{ spente: unknown[] }>().spente).toHaveLength(2);
    expect((await chiama('GET', '/me/preferenze-notifiche', altro)).json()).toMatchObject({
      digest: { ora: 18 },
      spente: [],
    });
    expect(
      (
        await chiama('PUT', '/me/preferenze-notifiche', u, {
          digest: { attivo: true, ora: 24 },
          spente: [],
        })
      ).statusCode,
    ).toBe(400);
    const anonimo = await appTest.app.inject({
      method: 'GET',
      url: '/api/v1/me/preferenze-notifiche',
    });
    expect(anonimo.statusCode).toBe(401);

    const [r] = await appTest.admin<{ token: string }[]>`
      select token_disiscrizione as token from impostazione_digest where utente_id = ${u.id}`;
    const disiscrivi = (token: string) =>
      appTest.app.inject({
        method: 'POST',
        url: '/api/v1/disiscrizione-digest',
        headers: CSRF,
        payload: { token },
      });
    expect((await disiscrivi('0'.repeat(64))).statusCode).toBe(404);
    expect((await disiscrivi('non-valido')).statusCode).toBe(400);
    expect((await disiscrivi(r?.token ?? '')).statusCode).toBe(204);
    expect((await chiama('GET', '/me/preferenze-notifiche', u)).json()).toMatchObject({
      digest: { attivo: false, ora: 7 },
    });
  });
});
