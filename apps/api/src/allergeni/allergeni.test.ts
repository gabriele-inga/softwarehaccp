/**
 * Allergeni delle ricette (F-303): propagazione dai semilavorati, tracce, dati incompleti,
 * matrice, richiesta del PDF; permessi e isolamento.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

describe('allergeni delle ricette (F-303)', () => {
  it('propagazione, tracce, incompleti, matrice e PDF', async () => {
    const { t, amministratore } = await azienda();
    const materia = async (nome: string, scheda: object | null) => {
      const id = (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{
        id: string;
      }>().id;
      if (scheda) await chiama('PUT', `${t}/materie-prime/${id}/scheda`, amministratore, scheda);
      return id;
    };
    const latte = await materia('Latte', { allergeni: ['latte'], tracce: [] });
    const farina = await materia('Farina', { allergeni: ['glutine'], tracce: ['soia'] });
    const vaniglia = await materia('Vaniglia', null);
    const ricetta = async (corpo: object, righe: object[]) => {
      const id = (await chiama('POST', `${t}/ricette`, amministratore, corpo)).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/ricette/${id}/composizione`, amministratore, { righe });
      return id;
    };
    const crema = await ricetta({ nome: 'Crema', tipo: 'semilavorato' }, [
      { materiaPrimaId: latte, quantita: 1, unita: 'l' },
    ]);
    const torta = await ricetta({ nome: 'Torta' }, [
      { sottoRicettaId: crema, quantita: 300, unita: 'g' },
      { materiaPrimaId: farina, quantita: 200, unita: 'g' },
    ]);
    await ricetta({ nome: 'Biscotto' }, [
      { materiaPrimaId: farina, quantita: 100, unita: 'g' },
      { materiaPrimaId: vaniglia, quantita: 1, unita: 'g' },
    ]);

    const a = await chiama('GET', `${t}/ricette/${torta}/allergeni`, amministratore);
    expect(a.statusCode, a.body).toBe(200);
    expect(a.json()).toMatchObject({
      contiene: ['glutine', 'latte'],
      tracce: ['soia'],
      completo: true,
      ingredienti: [
        { nome: 'Latte', via: ['Crema'], allergeni: ['latte'] },
        { nome: 'Farina', via: [], allergeni: ['glutine'], tracce: ['soia'] },
      ],
    });

    const m = (await chiama('GET', `${t}/allergeni/matrice`, amministratore)).json<{
      righe: { nome: string; contiene: string[]; completo: boolean }[];
    }>();
    expect(m.righe.map((r) => [r.nome, r.contiene, r.completo])).toEqual([
      ['Biscotto', ['glutine'], false],
      ['Crema', ['latte'], true],
      ['Torta', ['glutine', 'latte'], true],
    ]);
    const solo = (
      await chiama('GET', `${t}/allergeni/matrice?tipo=semilavorato`, amministratore)
    ).json<{ righe: { nome: string }[] }>();
    expect(solo.righe.map((r) => r.nome)).toEqual(['Crema']);

    const pdf = await chiama('POST', `${t}/export`, amministratore, { tipo: 'matrice_allergeni' });
    expect(pdf.statusCode, pdf.body).toBe(202);
    expect(pdf.json()).toMatchObject({ tipo: 'matrice_allergeni', sedeId: null, stato: 'in_coda' });
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const ricettaB = (
      await chiama('POST', `${b.t}/ricette`, b.amministratore, { nome: 'Segreta' })
    ).json<{ id: string }>().id;
    expect(
      (await chiama('GET', `${a.t}/ricette/${ricettaB}/allergeni`, a.amministratore)).statusCode,
    ).toBe(404);
    const m = (await chiama('GET', `${a.t}/allergeni/matrice`, a.amministratore)).json<{
      righe: unknown[];
    }>();
    expect(m.righe).toEqual([]);
    const responsabile = await a.membro('responsabile_haccp', '*');
    expect((await chiama('GET', `${a.t}/allergeni/matrice`, responsabile)).statusCode).toBe(200);
    expect(
      codiceErrore(
        await chiama('POST', `${a.t}/export`, a.amministratore, {
          tipo: 'matrice_allergeni',
          sedeId: a.s1,
        }),
      ),
    ).toBe('VALIDAZIONE');
  });
});
