/** Bozza di etichetta per l'esportazione (F-310): composizione, mercati, permessi, isolamento. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

interface Bozza {
  mercato: string;
  denominazione: string;
  contiene: { titolo: string; voci: { nome: string; specifica: string | null }[] } | null;
  nonPrevisti: string[];
  pannello: {
    titolo: string;
    porzioneG: number | null;
    righe: { nome: string; valori: (string | null)[] }[];
  };
  mancanze: { codice: string; dettagli: string[] }[];
}

describe('etichetta per l’esportazione (F-310)', () => {
  it('Stati Uniti e ANZ dai dati della ricetta; mercato non valido 400', async () => {
    const { t, amministratore } = await azienda();
    const materia = async (nome: string, scheda: object) => {
      const id = (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/materie-prime/${id}/scheda`, amministratore, scheda);
      return id;
    };
    const latte = await materia('Latte', { allergeni: ['latte'], tracce: [] });
    const lupini = await materia('Farina di lupini', { allergeni: ['lupini'], tracce: [] });
    const r = (
      await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Budino', pesoPorzioneG: 120 })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/ricette/${r}/composizione`, amministratore, {
      righe: [
        { materiaPrimaId: latte, quantita: 500, unita: 'g' },
        { materiaPrimaId: lupini, quantita: 50, unita: 'g' },
      ],
    });
    const usa = await chiama(
      'GET',
      `${t}/ricette/${r}/etichetta-export?mercato=usa`,
      amministratore,
    );
    expect(usa.statusCode, usa.body).toBe(200);
    const u = usa.json<Bozza>();
    expect(u.denominazione).toBe('Budino');
    expect(u.contiene).toEqual({ titolo: 'Contains', voci: [{ nome: 'Milk', specifica: null }] });
    // Il lupino non è un allergene maggiore negli Stati Uniti.
    expect(u.nonPrevisti).toEqual(['lupini']);
    expect(u.pannello.titolo).toBe('Nutrition Facts');
    expect(u.mancanze.map((m) => m.codice)).toContain('nutrienti_assenti');

    const anz = (
      await chiama('GET', `${t}/ricette/${r}/etichetta-export?mercato=anz`, amministratore)
    ).json<Bozza>();
    expect(anz.contiene?.voci.map((v) => v.nome)).toEqual(['milk', 'lupin']);
    expect(anz.nonPrevisti).toEqual([]);

    expect(
      (await chiama('GET', `${t}/ricette/${r}/etichetta-export?mercato=cina`, amministratore))
        .statusCode,
    ).toBe(400);
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const dipendente = await a.membro('dipendente', [a.s1]);
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    const segreta = (
      await chiama('POST', `${b.t}/ricette`, b.amministratore, { nome: 'Segreta' })
    ).json<{ id: string }>().id;
    expect(
      (await chiama('GET', `${a.t}/ricette/${pane}/etichetta-export?mercato=canada`, dipendente))
        .statusCode,
    ).toBe(200);
    expect(
      (
        await chiama(
          'GET',
          `${a.t}/ricette/${segreta}/etichetta-export?mercato=canada`,
          a.amministratore,
        )
      ).statusCode,
    ).toBe(404);
  });
});
