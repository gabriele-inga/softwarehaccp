/**
 * Valori nutrizionali della ricetta (F-302): dati delle schede (F-301) attraverso un
 * semilavorato, resa, porzione, avvisi; permessi e isolamento. Valori di fantasia.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

interface Nutrizione {
  pesoFinaleG: number | null;
  per100g: Record<string, { valore: number; completo: boolean }> | null;
  perPorzione: Record<string, { valore: number; completo: boolean }> | null;
  avvisi: { tipo: string; nome: string }[];
}

describe('nutrizione della ricetta (F-302)', () => {
  it('calcolo attraverso un semilavorato, avvisi sui dati mancanti', async () => {
    const { t, amministratore, membro } = await azienda();
    const materia = async (nome: string, scheda: object | null) => {
      const id = (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{
        id: string;
      }>().id;
      if (scheda) await chiama('PUT', `${t}/materie-prime/${id}/scheda`, amministratore, scheda);
      return id;
    };
    const tutti = {
      energia_kj: 0,
      energia_kcal: 0,
      grassi_saturi: 0,
      zuccheri: 0,
      sale: 0,
    };
    const farina = await materia('Farina', {
      nutrienti: { ...tutti, grassi: 2, carboidrati: 70, proteine: 10 },
    });
    const acqua = await materia('Acqua', {
      nutrienti: { ...tutti, grassi: 0, carboidrati: 0, proteine: 0 },
    });
    const sale = await materia('Sale', null);
    const ricetta = async (corpo: object, righe: object[]) => {
      const id = (await chiama('POST', `${t}/ricette`, amministratore, corpo)).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/ricette/${id}/composizione`, amministratore, { righe });
      return id;
    };
    const impasto = await ricetta({ nome: 'Impasto', tipo: 'semilavorato', resaPercentuale: 80 }, [
      { materiaPrimaId: farina, quantita: 600, unita: 'g' },
      { materiaPrimaId: acqua, quantita: 400, unita: 'g' },
    ]);
    const pane = await ricetta({ nome: 'Pane', pesoPorzioneG: 50 }, [
      { sottoRicettaId: impasto, quantita: 400, unita: 'g' },
      { materiaPrimaId: sale, quantita: 8, unita: 'g' },
    ]);

    const r = await chiama('GET', `${t}/ricette/${impasto}/nutrizione`, amministratore);
    expect(r.statusCode, r.body).toBe(200);
    const i = r.json<Nutrizione>();
    // 600 g farina + 400 g acqua = 1000 g, resa 80% → 800 g; proteine 60/800·100 = 7,5.
    expect(i.pesoFinaleG).toBe(800);
    expect(i.per100g?.proteine).toEqual({ valore: 7.5, completo: true });

    const p = (
      await chiama('GET', `${t}/ricette/${pane}/nutrizione`, amministratore)
    ).json<Nutrizione>();
    // 400 g d'impasto = metà dell'impasto: 30 g proteine su 408 g.
    expect(p.pesoFinaleG).toBe(408);
    expect(p.per100g?.proteine?.valore).toBeCloseTo((30 / 408) * 100, 5);
    expect(p.per100g?.proteine?.completo).toBe(false);
    expect(p.perPorzione?.proteine?.valore).toBeCloseTo((30 / 408) * 50, 5);
    expect(p.avvisi).toContainEqual(
      expect.objectContaining({ tipo: 'nutrienti_mancanti', nome: 'Sale' }),
    );

    // Lettura anche per chi non gestisce l'anagrafica (come le ricette).
    const responsabile = await membro('responsabile_haccp', '*');
    expect((await chiama('GET', `${t}/ricette/${pane}/nutrizione`, responsabile)).statusCode).toBe(
      200,
    );
    // Isolamento: un'altra azienda non vede la ricetta.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/ricette/${pane}/nutrizione`, altra.amministratore))
        .statusCode,
    ).toBe(404);
  });
});
