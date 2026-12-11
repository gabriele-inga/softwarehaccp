/** Etichette multilingua (F-311): traduzioni, anteprima in lingua, audit, permessi, isolamento. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Traduzioni {
  lingua: string;
  testiIt: { nome: string | null };
  ricetta: { nome: string | null; conservazione: string | null };
  voci: { id: string; tipo: string; nomeIt: string; nome: string | null }[];
}

describe('etichette multilingua (F-311)', () => {
  it('voci dell’albero, salvataggio, anteprima in inglese, audit, voce estranea 422', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const materia = async (nome: string, allergeni: string[]) => {
      const id = (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/materie-prime/${id}/scheda`, amministratore, {
        allergeni,
        tracce: [],
      });
      return id;
    };
    const ricetta = async (corpo: object, righe: object[]) => {
      const id = (await chiama('POST', `${t}/ricette`, amministratore, corpo)).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/ricette/${id}/composizione`, amministratore, { righe });
      return id;
    };
    const latte = await materia('Latte intero', ['latte']);
    const farina = await materia('Farina di grano', ['glutine']);
    const estranea = await materia('Sale', []);
    const crema = await ricetta({ nome: 'Crema', tipo: 'semilavorato' }, [
      { materiaPrimaId: latte, quantita: 500, unita: 'g' },
    ]);
    const torta = await ricetta({ nome: 'Torta' }, [
      { materiaPrimaId: farina, quantita: 200, unita: 'g' },
      { sottoRicettaId: crema, quantita: 300, unita: 'g' },
    ]);
    await chiama('PUT', `${t}/ricette/${torta}/etichetta`, amministratore, {
      denominazione: 'Torta della casa',
      quantitaNetta: 500,
      unitaQuantita: 'g',
      tipoData: 'scadenza',
      giorniDurata: 3,
      conservazione: 'Conservare tra 0 e 4 °C.',
      istruzioniUso: null,
      operatore: 'Pasticceria Esempio',
      origine: null,
      quid: [],
      mostraNutrizione: false,
      mostraTracce: true,
    });

    const url = `${t}/ricette/${torta}/traduzioni?lingua=en`;
    const vuote = (await chiama('GET', url, amministratore)).json<Traduzioni>();
    expect(vuote.testiIt.nome).toBe('Torta della casa');
    expect(vuote.ricetta.nome).toBeNull();
    expect(vuote.voci.map((v) => [v.nomeIt, v.tipo])).toEqual([
      ['Farina di grano', 'materia'],
      ['Crema', 'semilavorato'],
      ['Latte intero', 'materia'],
    ]);

    const salva = await chiama('PUT', url, amministratore, {
      ricetta: { nome: 'House cake', conservazione: 'Keep at 0–4 °C.', istruzioniUso: null },
      voci: [
        { id: farina, tipo: 'materia', nome: 'Wheat flour' },
        { id: crema, tipo: 'semilavorato', nome: 'Custard' },
        { id: latte, tipo: 'materia', nome: 'Whole milk' },
      ],
    });
    expect(salva.statusCode, salva.body).toBe(200);
    expect(salva.json<Traduzioni>().voci.map((v) => v.nome)).toEqual([
      'Wheat flour',
      'Custard',
      'Whole milk',
    ]);

    const en = (
      await chiama('GET', `${t}/ricette/${torta}/etichetta?lingua=en`, amministratore)
    ).json<{
      anteprima: {
        lingua: string;
        denominazione: string;
        intestazioni: { ingredienti: string };
        ingredienti: { testo: string; evidenza: boolean }[];
        mancanze: string[];
      };
    }>().anteprima;
    expect(en.lingua).toBe('en');
    expect(en.denominazione).toBe('House cake');
    expect(en.intestazioni.ingredienti).toBe('Ingredients:');
    expect(en.ingredienti.map((s) => (s.evidenza ? `*${s.testo}*` : s.testo)).join('')).toBe(
      'Custard (Whole *milk*), *Wheat* flour',
    );
    expect(en.mancanze).not.toContain('traduzione');

    // Una materia prima fuori dalla ricetta non si traduce da qui.
    expect(
      codiceErrore(
        await chiama('PUT', url, amministratore, {
          ricetta: { nome: null, conservazione: null, istruzioniUso: null },
          voci: [{ id: estranea, tipo: 'materia', nome: 'Salt' }],
        }),
      ),
    ).toBe('VOCE_NON_VALIDA');
    expect(
      (await chiama('GET', `${t}/ricette/${torta}/traduzioni?lingua=it`, amministratore))
        .statusCode,
    ).toBe(400);

    const audit = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'traduzione_etichetta'`;
    expect(audit.map((x) => x.azione)).toEqual(['modifica']);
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
    const corpo = {
      ricetta: { nome: 'Bread', conservazione: null, istruzioniUso: null },
      voci: [],
    };
    expect(
      (await chiama('GET', `${a.t}/ricette/${pane}/traduzioni?lingua=de`, dipendente)).statusCode,
    ).toBe(200);
    expect(
      (await chiama('PUT', `${a.t}/ricette/${pane}/traduzioni?lingua=de`, dipendente, corpo))
        .statusCode,
    ).toBe(403);
    expect(
      (
        await chiama(
          'PUT',
          `${a.t}/ricette/${segreta}/traduzioni?lingua=de`,
          a.amministratore,
          corpo,
        )
      ).statusCode,
    ).toBe(404);
  });
});
