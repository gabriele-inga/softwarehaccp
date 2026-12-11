/**
 * Scheda prodotto (F-322): testi dell'operatore, composizione e allergeni dalle ricette, durata
 * dall'etichetta, solo prodotti, audit, permessi, isolamento, PDF.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('scheda prodotto (F-322)', () => {
  it('composta da ricette ed etichetta; salvataggio con audit; PDF', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const farina = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Farina' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/materie-prime/${farina}/scheda`, amministratore, {
      allergeni: ['glutine'],
      tracce: ['soia'],
    });
    const nuova = async (corpo: object, righe: object[]) => {
      const id = (await chiama('POST', `${t}/ricette`, amministratore, corpo)).json<{
        id: string;
      }>().id;
      await chiama('PUT', `${t}/ricette/${id}/composizione`, amministratore, { righe });
      return id;
    };
    const impasto = await nuova({ nome: 'Impasto', tipo: 'semilavorato' }, [
      { materiaPrimaId: farina, quantita: 1, unita: 'kg' },
    ]);
    const pane = await nuova({ nome: 'Pane' }, [
      { sottoRicettaId: impasto, quantita: 500, unita: 'g' },
    ]);
    const url = `${t}/ricette/${pane}/scheda-prodotto`;

    const vuota = await chiama('GET', url, amministratore);
    expect(vuota.statusCode, vuota.body).toBe(200);
    expect(vuota.json()).toMatchObject({
      nome: 'Pane',
      ingredienti: [{ nome: 'Farina', via: ['Impasto'] }],
      contiene: ['glutine'],
      tracce: ['soia'],
      etichetta: null,
      aggiornatoIl: null,
      campi: { usoPrevisto: null },
    });

    const et = await chiama('PUT', `${t}/ricette/${pane}/etichetta`, amministratore, {
      denominazione: null,
      quantitaNetta: null,
      unitaQuantita: null,
      tipoData: 'scadenza',
      giorniDurata: 3,
      conservazione: 'In luogo fresco e asciutto',
      istruzioniUso: null,
      operatore: null,
      origine: null,
      quid: [],
      mostraNutrizione: false,
      mostraTracce: false,
    });
    expect(et.statusCode, et.body).toBe(200);
    const salvata = await chiama('PUT', url, amministratore, {
      trasformazione: ' Cottura in forno ',
      usoPrevisto: 'Consumo tal quale',
      consumatori: '',
    });
    expect(salvata.statusCode, salvata.body).toBe(200);
    expect(salvata.json()).toMatchObject({
      campi: {
        trasformazione: 'Cottura in forno',
        usoPrevisto: 'Consumo tal quale',
        consumatori: null,
      },
      etichetta: { giorniDurata: 3, tipoData: 'scadenza' },
    });
    await chiama('PUT', url, amministratore, { usoPrevisto: 'Da riscaldare' });
    const azioni = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'scheda_prodotto' order by id`;
    expect(azioni.map((a) => a.azione)).toEqual(['crea', 'modifica']);

    // Solo prodotti.
    expect(
      codiceErrore(await chiama('GET', `${t}/ricette/${impasto}/scheda-prodotto`, amministratore)),
    ).toBe('NON_PRODOTTO');

    for (const corpo of [{ ricettaId: pane }, {}]) {
      const pdf = await chiama('POST', `${t}/export`, amministratore, {
        tipo: 'scheda_prodotto',
        ...corpo,
      });
      expect(pdf.statusCode, pdf.body).toBe(202);
    }
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const panB = (
      await chiama('POST', `${b.t}/ricette`, b.amministratore, { nome: 'Segreto' })
    ).json<{ id: string }>().id;
    expect(
      (await chiama('GET', `${a.t}/ricette/${panB}/scheda-prodotto`, a.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PUT', `${a.t}/ricette/${panB}/scheda-prodotto`, a.amministratore, {
          usoPrevisto: 'x',
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${a.t}/export`, a.amministratore, {
          tipo: 'scheda_prodotto',
          ricettaId: panB,
        })
      ).statusCode,
    ).toBe(404);
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    const dipendente = await a.membro('dipendente', [a.s1]);
    expect(
      (await chiama('GET', `${a.t}/ricette/${pane}/scheda-prodotto`, dipendente)).statusCode,
    ).toBe(200);
    expect(
      (
        await chiama('PUT', `${a.t}/ricette/${pane}/scheda-prodotto`, dipendente, {
          usoPrevisto: 'x',
        })
      ).statusCode,
    ).toBe(403);
  });
});
