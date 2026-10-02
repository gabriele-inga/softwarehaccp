/** Riferimenti normativi (F-065): catalogo vuoto, associazioni, bozza, permessi, isolamento. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('riferimenti normativi', () => {
  it('catalogo vuoto, collegamento a sezioni (solo in bozza) e modelli, eliminazione', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    const catalogo = async () =>
      (await chiama('GET', `${t}/riferimenti`, amministratore)).json<{
        riferimenti: { id: string; titolo: string }[];
      }>().riferimenti;
    // Q-001: nessun riferimento precaricato.
    expect(await catalogo()).toEqual([]);
    // Titoli ed estremi inseriti dal consulente: qui sono segnaposto della prova.
    const crea = (titolo: string, extra: object = {}) =>
      chiama('POST', `${t}/riferimenti`, amministratore, { titolo, ...extra });
    const r1 = (await crea('Riferimento di prova A', { url: 'https://esempio.it/a' })).json<{
      id: string;
    }>().id;
    const r2 = (await crea('Riferimento di prova B')).json<{ id: string }>().id;
    expect((await crea('x', { url: 'javascript:alert(1)' })).statusCode).toBe(400);

    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const dettaglio = async () =>
      (await chiama('GET', `${t}/piani/${piano.id}`, amministratore)).json<{
        sezioni: { id: string; riferimenti: { id: string; titolo: string }[] }[];
      }>();
    const sezione = (await dettaglio()).sezioni[0]?.id ?? '';
    const collega = (corpo: object, u = amministratore) =>
      chiama('PUT', `${t}/riferimenti/collegamenti`, u, corpo);
    const res = await collega({
      entitaTipo: 'piano_sezione',
      entitaId: sezione,
      riferimenti: [r1, r2],
    });
    expect(
      res
        .json<{ riferimenti: { id: string }[] }>()
        .riferimenti.map((r) => r.id)
        .sort(),
    ).toEqual([r1, r2].sort());
    expect((await dettaglio()).sezioni[0]?.riferimenti.map((r) => r.titolo)).toEqual([
      'Riferimento di prova A',
      'Riferimento di prova B',
    ]);

    // Modello di registro: serve config_registri gestione.
    const modello = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    expect(
      (await collega({ entitaTipo: 'modello_registro', entitaId: modello, riferimenti: [r2] }))
        .statusCode,
    ).toBe(200);
    const letti = (
      await chiama(
        'GET',
        `${t}/riferimenti/collegamenti?entitaTipo=modello_registro&entitaId=${modello}`,
        amministratore,
      )
    ).json<{ riferimenti: { id: string }[] }>().riferimenti;
    expect(letti.map((r) => r.id)).toEqual([r2]);
    expect(
      codiceErrore(
        await collega({ entitaTipo: 'fase_processo', entitaId: randomUUID(), riferimenti: [] }),
      ),
    ).toBe('TIPO_NON_DISPONIBILE');
    expect(
      codiceErrore(
        await collega({
          entitaTipo: 'modello_registro',
          entitaId: modello,
          riferimenti: [randomUUID()],
        }),
      ),
    ).toBe('RIFERIMENTO_NON_VALIDO');

    // Il Dipendente legge ma non collega né modifica il catalogo.
    const dipendente = await membro('dipendente', '*');
    expect((await chiama('GET', `${t}/riferimenti`, dipendente)).statusCode).toBe(200);
    expect((await chiama('POST', `${t}/riferimenti`, dipendente, { titolo: 'x' })).statusCode).toBe(
      403,
    );

    // Fuori dalla bozza i collegamenti delle sezioni non cambiano.
    await admin`update piano_versione set stato = 'approvata' where id = ${piano.versione.id}`;
    expect(
      codiceErrore(
        await collega({ entitaTipo: 'piano_sezione', entitaId: sezione, riferimenti: [] }),
      ),
    ).toBe('VERSIONE_NON_MODIFICABILE');

    // Eliminare un riferimento toglie anche le associazioni.
    expect((await chiama('DELETE', `${t}/riferimenti/${r2}`, amministratore)).statusCode).toBe(204);
    expect((await dettaglio()).sezioni[0]?.riferimenti.map((r) => r.id)).toEqual([r1]);
    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log where tenant_id = ${tenantId}
        and (entita_tipo = 'riferimento_normativo' or entita_id = ${sezione}) order by id`;
    expect(audit.map((a) => `${a.entita_tipo}:${a.azione}`)).toEqual([
      'riferimento_normativo:crea',
      'riferimento_normativo:crea',
      'piano_sezione:modifica',
      'riferimento_normativo:elimina',
    ]);

    // Altra azienda: non vede né collega.
    const altra = await azienda();
    expect((await chiama('GET', `${altra.t}/riferimenti`, altra.amministratore)).json()).toEqual({
      riferimenti: [],
    });
    expect(
      (
        await chiama('PUT', `${altra.t}/riferimenti/collegamenti`, altra.amministratore, {
          entitaTipo: 'modello_registro',
          entitaId: modello,
          riferimenti: [],
        })
      ).statusCode,
    ).toBe(404);
  });
});
