/** Impaginazione delle etichette (F-308): standard, salvataggio completato, permessi, audit, isolamento. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('impaginazione delle etichette (F-308)', () => {
  it('standard, poi salvata con i blocchi mancanti in coda; audit', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const url = `${t}/etichette/layout`;
    const standard = (await chiama('GET', url, amministratore)).json<{
      ordine: string[];
      scala: number;
      standard: boolean;
    }>();
    expect(standard).toMatchObject({ scala: 100, standard: true });
    expect(standard.ordine).toHaveLength(14);

    const salvato = await chiama('PUT', url, amministratore, {
      ordine: ['lotto', 'denominazione'],
      scala: 125,
    });
    expect(salvato.statusCode, salvato.body).toBe(200);
    const corpo = salvato.json<{ ordine: string[]; scala: number; standard: boolean }>();
    expect(corpo.ordine.slice(0, 3)).toEqual(['lotto', 'denominazione', 'ingredienti']);
    expect(corpo.ordine).toHaveLength(14);
    expect(corpo).toMatchObject({ scala: 125, standard: false });
    // Il carattere non scende sotto quello del formato.
    expect((await chiama('PUT', url, amministratore, { ordine: [], scala: 90 })).statusCode).toBe(
      400,
    );
    await chiama('PUT', url, amministratore, { ordine: [], scala: 150 });

    // Chi registra legge l'impaginazione (anteprima) ma non la cambia.
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', url, dipendente)).json()).toMatchObject({ scala: 150 });
    expect((await chiama('PUT', url, dipendente, { ordine: [], scala: 100 })).statusCode).toBe(403);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'layout_etichetta' order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);

    // Un'altra azienda resta con l'impaginazione standard.
    const b = await azienda();
    expect((await chiama('GET', `${b.t}/etichette/layout`, b.amministratore)).json()).toMatchObject(
      { scala: 100, standard: true },
    );
  });
});
