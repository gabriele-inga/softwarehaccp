/**
 * Schede delle materie prime (F-301): nutrienti, allergeni e tracce, costo; dati mancanti
 * segnalati; permessi, audit, isolamento.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Scheda {
  materiaPrimaId: string;
  nome: string;
  nutrienti: Record<string, number>;
  riferimentoNutrienti: string;
  allergeni: string[] | null;
  tracce: string[] | null;
  costoAcquisto: number | null;
  costoUnita: string | null;
  mancanze: string[];
  nutrientiMancanti: string[];
}

describe('schede delle materie prime (F-301)', () => {
  it('scheda vuota, compilazione parziale, dati mancanti, audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const m = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Farina', unita: 'kg' })
    ).json<{ id: string }>().id;
    const url = `${t}/materie-prime/${m}/scheda`;

    const vuota = (await chiama('GET', url, amministratore)).json<Scheda>();
    expect(vuota).toMatchObject({
      nome: 'Farina',
      nutrienti: {},
      riferimentoNutrienti: '100g',
      allergeni: null,
      tracce: null,
      mancanze: ['allergeni', 'nutrienti', 'costo'],
    });
    expect(vuota.nutrientiMancanti).toEqual([
      'energia_kj',
      'energia_kcal',
      'grassi',
      'grassi_saturi',
      'carboidrati',
      'zuccheri',
      'proteine',
      'sale',
    ]);

    // Valori di fantasia per la prova: nessun valore precaricato dal software.
    const r1 = await chiama('PUT', url, amministratore, {
      allergeni: ['glutine'],
      tracce: ['soia', 'frutta_guscio', 'soia'],
    });
    expect(codiceErrore(r1)).toBe('VALIDAZIONE');
    const r2 = await chiama('PUT', url, amministratore, {
      allergeni: ['glutine'],
      tracce: ['soia', 'uova'],
      nutrienti: { energia_kj: 1450, energia_kcal: 340, proteine: 11 },
      baseNutrienti: 'dati_generali',
      fonteNutrienti: 'scheda tecnica del fornitore',
    });
    expect(r2.statusCode, r2.body).toBe(200);
    // Allergeni sempre in ordine di Allegato II.
    expect(r2.json<Scheda>()).toMatchObject({
      allergeni: ['glutine'],
      tracce: ['uova', 'soia'],
      mancanze: ['nutrienti', 'costo'],
      nutrientiMancanti: ['grassi', 'grassi_saturi', 'carboidrati', 'zuccheri', 'sale'],
    });

    // Solo i campi inviati cambiano; allergeni [] = dichiarato senza allergeni.
    const r3 = await chiama('PUT', url, amministratore, {
      allergeni: [],
      tracce: null,
      costoAcquisto: 0.85,
      costoUnita: 'kg',
      costoAggiornatoIl: '2026-12-01',
    });
    expect(r3.json<Scheda>()).toMatchObject({
      allergeni: [],
      tracce: null,
      costoAcquisto: 0.85,
      nutrienti: { energia_kj: 1450, energia_kcal: 340, proteine: 11 },
      mancanze: ['nutrienti'],
    });

    // Codici sconosciuti, valori negativi, traccia uguale a un allergene, costo senza unità.
    expect(codiceErrore(await chiama('PUT', url, amministratore, { allergeni: ['noci'] }))).toBe(
      'VALIDAZIONE',
    );
    expect(
      codiceErrore(await chiama('PUT', url, amministratore, { nutrienti: { grassi: -1 } })),
    ).toBe('VALIDAZIONE');
    expect(
      codiceErrore(
        await chiama('PUT', url, amministratore, { allergeni: ['latte'], tracce: ['latte'] }),
      ),
    ).toBe('TRACCIA_GIA_ALLERGENE');
    expect(codiceErrore(await chiama('PUT', url, amministratore, { costoUnita: null }))).toBe(
      'COSTO_INCOMPLETO',
    );

    const elenco = (await chiama('GET', `${t}/materie-prime/schede`, amministratore)).json<{
      schede: Scheda[];
    }>().schede;
    expect(elenco.map((s) => s.nome)).toEqual(['Farina']);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'materia_prima_scheda'
       order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
  });

  it('permessi: il responsabile legge, solo chi gestisce l’anagrafica scrive', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const responsabile = await membro('responsabile_haccp', '*');
    const dipendente = await membro('dipendente', [s1]);
    const m = (await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Burro' })).json<{
      id: string;
    }>().id;
    const url = `${t}/materie-prime/${m}/scheda`;
    expect((await chiama('GET', url, responsabile)).statusCode).toBe(200);
    expect((await chiama('GET', `${t}/materie-prime/schede`, responsabile)).statusCode).toBe(200);
    expect((await chiama('PUT', url, responsabile, { allergeni: ['latte'] })).statusCode).toBe(403);
    expect((await chiama('GET', url, dipendente)).statusCode).toBe(403);
    expect((await chiama('PUT', url, amministratore, { allergeni: ['latte'] })).statusCode).toBe(
      200,
    );
  });

  it('isolamento: la scheda di un’altra azienda non si legge né si scrive', async () => {
    const a = await azienda();
    const b = await azienda();
    const mB = (
      await chiama('POST', `${b.t}/materie-prime`, b.amministratore, { nome: 'Segreta' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${b.t}/materie-prime/${mB}/scheda`, b.amministratore, {
      allergeni: ['sesamo'],
    });
    expect(
      (await chiama('GET', `${a.t}/materie-prime/${mB}/scheda`, a.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('PUT', `${a.t}/materie-prime/${mB}/scheda`, a.amministratore, { tracce: [] }))
        .statusCode,
    ).toBe(404);
    const elencoA = (await chiama('GET', `${a.t}/materie-prime/schede`, a.amministratore)).json<{
      schede: Scheda[];
    }>().schede;
    expect(elencoA.map((s) => s.nome)).not.toContain('Segreta');
  });
});
