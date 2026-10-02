/** Regole di notifica (F-067): solo con notifiche:G, aziendali e di sede, audit, isolamento. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('regole di notifica', () => {
  it('crea, sostituisce ed elimina regole; permessi, destinatari e ambito', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const regola = {
      sedeId: null,
      evento: 'valore.fuori_limite',
      ruoli: ['admin'],
      utenti: [],
      canali: ['in_app'],
      anticipoMinuti: null,
      attiva: true,
    };
    const salva = (corpo: object, u = amministratore) =>
      chiama('PUT', `${t}/regole-notifica`, u, { ...regola, ...corpo });
    expect((await chiama('GET', `${t}/regole-notifica`, amministratore)).json()).toEqual({
      regole: [],
    });
    const r1 = await salva({});
    expect(r1.statusCode).toBe(200);
    // Stessa coppia (sede, evento): la regola si sostituisce.
    const r2 = await salva({ ruoli: ['admin', 'responsabile_haccp'] });
    expect(r2.json<{ id: string }>().id).toBe(r1.json<{ id: string }>().id);
    const diSede = (await salva({ sedeId: s1, ruoli: ['dipendente'] })).json<{ id: string }>();
    expect(
      (await chiama('GET', `${t}/regole-notifica`, amministratore)).json<{ regole: unknown[] }>()
        .regole,
    ).toHaveLength(2);
    expect(codiceErrore(await salva({ utenti: [randomUUID()] }))).toBe('UTENTE_NON_VALIDO');
    expect((await salva({ evento: 'altro' })).statusCode).toBe(400);

    // Solo notifiche:G (la Consulente ha scrittura, non gestione).
    const consulente = await membro('consulente', '*');
    expect((await chiama('GET', `${t}/regole-notifica`, consulente)).statusCode).toBe(403);
    expect((await salva({}, consulente)).statusCode).toBe(403);

    expect(
      (await chiama('DELETE', `${t}/regole-notifica/${diSede.id}`, amministratore)).statusCode,
    ).toBe(204);
    const audit = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_tipo = 'regola_notifica'
      order by id`;
    expect(audit.map((a) => a.azione)).toEqual(['crea', 'modifica', 'crea', 'elimina']);

    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/regole-notifica`, altra.amministratore)).json(),
    ).toEqual({ regole: [] });
    expect(
      (
        await chiama('PUT', `${altra.t}/regole-notifica`, altra.amministratore, {
          ...regola,
          sedeId: s2,
        })
      ).statusCode,
    ).toBe(404);
  });
});
