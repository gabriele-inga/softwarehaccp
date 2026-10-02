/** Analisi dei pericoli (F-062): matrice del consulente, pericoli per fase, nessun CCP automatico. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

// ESEMPIO – da definire dal consulente HACCP: matrice usata solo per la prova.
const MATRICE = {
  nome: 'Prova',
  assi: [
    {
      chiave: 'probabilita',
      etichetta: 'Probabilità',
      livelli: [1, 2, 3].map((valore) => ({ valore, etichetta: `P${String(valore)}` })),
    },
    {
      chiave: 'gravita',
      etichetta: 'Gravità',
      livelli: [1, 2, 3].map((valore) => ({ valore, etichetta: `G${String(valore)}` })),
    },
  ],
  operazione: 'prodotto',
  soglie: [
    { da: 0, etichetta: 'Basso', colore: 'verde' },
    { da: 6, etichetta: 'Alto', colore: 'rosso' },
  ],
};

describe('analisi dei pericoli', () => {
  it('matrice assente di default; pericoli valutati; la classificazione resta al consulente', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    expect((await chiama('GET', `${t}/matrice-rischio`, amministratore)).json()).toEqual({
      matrice: null,
    });
    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const v = piano.versione.id;
    const fase = (
      await chiama('POST', `${t}/versioni/${v}/fasi`, amministratore, { nome: 'Cottura' })
    ).json<{ id: string }>().id;
    const nuovo = (corpo: object) =>
      chiama('POST', `${t}/versioni/${v}/pericoli`, amministratore, {
        faseId: fase,
        categoria: 'biologico',
        descrizione: 'Pericolo di prova',
        ...corpo,
      });
    // Senza matrice si registra il pericolo ma non si valuta.
    let r = await nuovo({});
    expect(r.json()).toMatchObject({ esito: null, significativo: false, valutazione: {} });
    expect(codiceErrore(await nuovo({ valutazione: { probabilita: 2 } }))).toBe(
      'VALUTAZIONE_NON_VALIDA',
    );

    expect((await chiama('PUT', `${t}/matrice-rischio`, amministratore, MATRICE)).statusCode).toBe(
      200,
    );
    r = await nuovo({ valutazione: { probabilita: 3, gravita: 2 }, significativo: true });
    expect(r.json()).toMatchObject({
      esito: { punteggio: 6, soglia: { etichetta: 'Alto', colore: 'rosso' } },
      significativo: true,
    });
    const id = r.json<{ id: string }>().id;
    expect(codiceErrore(await nuovo({ valutazione: { probabilita: 9, gravita: 1 } }))).toBe(
      'VALUTAZIONE_NON_VALIDA',
    );
    const mod = await chiama('PATCH', `${t}/versioni/${v}/pericoli/${id}`, amministratore, {
      valutazione: { probabilita: 1, gravita: 2 },
    });
    expect(mod.json()).toMatchObject({ esito: { punteggio: 2, soglia: { etichetta: 'Basso' } } });

    // Il dettaglio del piano riporta i pericoli con il valore; nessun CCP creato in automatico.
    const d = (await chiama('GET', `${t}/piani/${piano.id}`, amministratore)).json<{
      pericoli: { id: string; esito: { punteggio: number } | null }[];
    }>();
    expect(d.pericoli.map((p) => p.esito?.punteggio ?? null)).toEqual([null, 2]);

    // Fase di un'altra versione, permessi, bozza, eliminazione della fase (cascade).
    const altroPiano = (
      await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Altro' })
    ).json<{ versione: { id: string } }>();
    expect(
      codiceErrore(
        await chiama('POST', `${t}/versioni/${altroPiano.versione.id}/pericoli`, amministratore, {
          faseId: fase,
          categoria: 'fisico',
          descrizione: 'x',
        }),
      ),
    ).toBe('FASE_NON_VALIDA');
    const dipendente = await membro('dipendente', '*');
    expect((await chiama('PUT', `${t}/matrice-rischio`, dipendente, MATRICE)).statusCode).toBe(403);
    await chiama('DELETE', `${t}/versioni/${v}/fasi/${fase}`, amministratore);
    expect(
      (
        await admin<
          { n: number }[]
        >`select count(*)::int as n from pericolo where versione_id = ${v}`
      )[0]?.n,
    ).toBe(0);
    const audit = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log where tenant_id = ${tenantId}
        and entita_tipo in ('matrice_rischio', 'pericolo') order by id`;
    expect(audit.map((a) => `${a.entita_tipo}:${a.azione}`)).toEqual([
      'pericolo:crea',
      'matrice_rischio:crea',
      'pericolo:crea',
      'pericolo:modifica',
    ]);

    // Altra azienda: la sua matrice resta vuota.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/matrice-rischio`, altra.amministratore)).json(),
    ).toEqual({
      matrice: null,
    });
  });
});
