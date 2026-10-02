/** Punti critici (F-063): tipo scelto dal consulente, codice stabile, collegamento ai punti. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface PuntoCritico {
  id: string;
  codice: string;
  puntiCollegati: number;
}

describe('punti critici', () => {
  it('codice unico nella versione; punti di controllo collegati anche in una nuova versione', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const v = piano.versione.id;
    const fase = (
      await chiama('POST', `${t}/versioni/${v}/fasi`, amministratore, { nome: 'Cottura' })
    ).json<{ id: string }>().id;
    const pericolo = (
      await chiama('POST', `${t}/versioni/${v}/pericoli`, amministratore, {
        faseId: fase,
        categoria: 'biologico',
        descrizione: 'Pericolo di prova',
      })
    ).json<{ id: string }>().id;
    // Contenuti scritti dal consulente: qui sono testi segnaposto della prova.
    const nuovo = (corpo: object) =>
      chiama('POST', `${t}/versioni/${v}/punti-critici`, amministratore, {
        faseId: fase,
        tipo: 'CCP',
        codice: 'CCP1',
        limitiCritici: 'Testo del consulente',
        ...corpo,
      });
    const r = await nuovo({ pericoloId: pericolo });
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({ codice: 'CCP1', tipo: 'CCP', puntiCollegati: 0 });
    const ccp = r.json<PuntoCritico>();
    expect(codiceErrore(await nuovo({}))).toBe('CODICE_DUPLICATO');
    expect(codiceErrore(await nuovo({ codice: 'X', faseId: randomUUID() }))).toBe(
      'FASE_NON_VALIDA',
    );

    // Due punti di controllo operativi portano il codice CCP1.
    const [p1, p2] = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'temperatura',
        apparecchi: [{ nome: 'Abbattitore' }, { nome: 'Forno' }],
      })
    ).json<{ punti: { id: string }[] }>().punti;
    for (const p of [p1, p2]) {
      await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${p?.id ?? ''}`, amministratore, {
        puntoCriticoCodice: 'CCP1',
      });
    }
    const dettaglio = async (id: string) =>
      (await chiama('GET', `${t}/piani/${id}`, amministratore)).json<{
        puntiCritici: PuntoCritico[];
      }>().puntiCritici;
    expect(await dettaglio(piano.id)).toMatchObject([{ codice: 'CCP1', puntiCollegati: 2 }]);

    // Una nuova versione con lo stesso codice resta collegata agli stessi punti (per codice).
    const [v2] = await admin<{ id: string }[]>`
      insert into piano_versione (tenant_id, piano_id, numero) values (${tenantId}, ${piano.id}, 2)
      returning id`;
    const f2 = randomUUID();
    await admin`insert into fase_processo (id, tenant_id, versione_id, nome)
      values (${f2}, ${tenantId}, ${v2?.id ?? ''}, 'Cottura')`;
    await admin`insert into punto_critico (tenant_id, versione_id, fase_id, tipo, codice)
      values (${tenantId}, ${v2?.id ?? ''}, ${f2}, 'CCP', 'CCP1')`;
    await admin`update piano set versione_corrente_id = ${v2?.id ?? ''} where id = ${piano.id}`;
    expect(await dettaglio(piano.id)).toMatchObject([{ codice: 'CCP1', puntiCollegati: 2 }]);

    // Modifica, permessi, eliminazione del pericolo (il punto critico resta), audit.
    await admin`update piano set versione_corrente_id = ${v} where id = ${piano.id}`;
    const mod = await chiama(
      'PATCH',
      `${t}/versioni/${v}/punti-critici/${ccp.id}`,
      amministratore,
      {
        tipo: 'CP',
        responsabile: 'Responsabile di cucina',
      },
    );
    expect(mod.json()).toMatchObject({ tipo: 'CP', responsabile: 'Responsabile di cucina' });
    const dipendente = await membro('dipendente', '*');
    expect(
      (await chiama('DELETE', `${t}/versioni/${v}/punti-critici/${ccp.id}`, dipendente)).statusCode,
    ).toBe(403);
    await chiama('DELETE', `${t}/versioni/${v}/pericoli/${pericolo}`, amministratore);
    expect(await dettaglio(piano.id)).toMatchObject([{ codice: 'CCP1', pericoloId: null }]);
    const audit = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${ccp.id} order by id`;
    expect(audit.map((a) => a.azione)).toEqual(['crea', 'modifica']);
  });
});
