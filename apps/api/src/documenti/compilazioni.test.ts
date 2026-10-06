/** Compilazione dei modelli di documento (F-166): validazione, PDF in coda, ambito, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('compilazioni', () => {
  it('valori controllati sul modello, PDF richiesto al worker, elenco e isolamento', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const compila = (u: Parameters<typeof chiama>[2], corpo: object) =>
      chiama('POST', `${t}/compilazioni`, u, corpo);

    const errato = await compila(amministratore, {
      modelloId: 'scheda-tecnica-prodotto',
      valori: { denominazione: '', data: 'ieri' },
    });
    expect(codiceErrore(errato)).toBe('VALORI_NON_VALIDI');
    expect(errato.json<{ errore: { dettagli: unknown } }>().errore.dettagli).toEqual({
      denominazione: ['Campo obbligatorio'],
      data: ['Data non valida'],
    });

    const ok = await compila(amministratore, {
      modelloId: 'scheda-tecnica-prodotto',
      sedeId: s1,
      titolo: 'Scheda tecnica — Ragù',
      valori: { denominazione: 'Ragù della casa', data: '2026-10-06', estraneo: 'x' },
    });
    expect(ok.statusCode).toBe(201);
    const c = ok.json<{
      id: string;
      exportId: string;
      titolo: string;
      valori: Record<string, unknown>;
      compilatoDa: string;
    }>();
    expect(c.titolo).toBe('Scheda tecnica — Ragù');
    expect(c.valori['denominazione']).toBe('Ragù della casa');
    expect(c.valori).not.toHaveProperty('estraneo');
    expect(c.compilatoDa).toBe('Admin');
    const [job] = await admin<{ tipo: string; parametri: unknown; sede_id: string }[]>`
      select tipo, parametri, sede_id from export_job where id = ${c.exportId}`;
    expect(job).toEqual({
      tipo: 'documento_compilato',
      parametri: { compilazioneId: c.id },
      sede_id: s1,
    });
    expect(appTest.exportAccodati.some((j) => j.exportId === c.exportId)).toBe(true);

    expect(
      (await chiama('GET', `${t}/compilazioni?modelloId=scheda-tecnica-prodotto`, amministratore))
        .json<{ compilazioni: { id: string }[] }>()
        .compilazioni.map((x) => x.id),
    ).toEqual([c.id]);

    // Permessi e ambito: il Dipendente non compila; sede fuori ambito; tipo non richiedibile.
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await compila(dipendente, { modelloId: 'scheda-tecnica-prodotto', valori: {} })).statusCode,
    ).toBe(403);
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect(
      (
        await compila(responsabile, {
          modelloId: 'scheda-tecnica-prodotto',
          sedeId: s2,
          valori: { denominazione: 'x' },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/export`, amministratore, { tipo: 'documento_compilato' }),
      ),
    ).toBe('TIPO_NON_RICHIEDIBILE');
    expect(
      (await compila(amministratore, { modelloId: 'inesistente', valori: {} })).statusCode,
    ).toBe(404);

    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/compilazioni/${c.id}`, altra.amministratore)).statusCode,
    ).toBe(404);
    const [voce] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'compilazione_documento'`;
    expect(voce?.n).toBe(1);
  });
});
