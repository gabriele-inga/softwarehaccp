/** Fasi di processo e diagramma (F-061): ordine, predecessori senza cicli, bozza, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Fase {
  id: string;
  nome: string;
  precedenti: string[];
}

describe('fasi di processo', () => {
  it('fasi con predecessori, niente cicli, ordine, eliminazione, diagramma e bozza', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const v = piano.versione.id;
    const nuova = async (nome: string, precedenti: string[] = []) =>
      (
        await chiama('POST', `${t}/versioni/${v}/fasi`, amministratore, { nome, precedenti })
      ).json<Fase>();
    const ricevimento = await nuova('Ricevimento');
    const stoccaggio = await nuova('Stoccaggio', [ricevimento.id]);
    const cottura = await nuova('Cottura', [stoccaggio.id]);
    expect(cottura.precedenti).toEqual([stoccaggio.id]);

    const modifica = (id: string, corpo: object) =>
      chiama('PATCH', `${t}/versioni/${v}/fasi/${id}`, amministratore, corpo);
    expect(codiceErrore(await modifica(ricevimento.id, { precedenti: [cottura.id] }))).toBe(
      'CICLO_FASI',
    );
    expect(codiceErrore(await modifica(ricevimento.id, { precedenti: [ricevimento.id] }))).toBe(
      'PREDECESSORE_NON_VALIDO',
    );
    expect(
      codiceErrore(
        await chiama('POST', `${t}/versioni/${v}/fasi`, amministratore, {
          nome: 'x',
          precedenti: [randomUUID()],
        }),
      ),
    ).toBe('PREDECESSORE_NON_VALIDO');
    expect(
      (await modifica(cottura.id, { precedenti: [ricevimento.id, stoccaggio.id] })).statusCode,
    ).toBe(200);

    const ordine = [cottura.id, ricevimento.id, stoccaggio.id];
    const r = await chiama('PUT', `${t}/versioni/${v}/fasi/ordine`, amministratore, { ordine });
    expect(r.json<{ fasi: Fase[] }>().fasi.map((f) => f.id)).toEqual(ordine);

    // Eliminando lo stoccaggio sparisce anche dai predecessori della cottura.
    await chiama('DELETE', `${t}/versioni/${v}/fasi/${stoccaggio.id}`, amministratore);
    const dettaglio = async () =>
      (await chiama('GET', `${t}/piani/${piano.id}`, amministratore)).json<{
        fasi: Fase[];
        diagrammaFileId: string | null;
      }>();
    expect((await dettaglio()).fasi.map((f) => [f.nome, f.precedenti])).toEqual([
      ['Cottura', [ricevimento.id]],
      ['Ricevimento', []],
    ]);

    // Diagramma: file del piano (immagine o PDF), della sede del piano o aziendale.
    const file = async (funzionalita: string, mime: string, sedeId: string | null) => {
      const id = randomUUID();
      await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
          nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
        values (${id}, ${tenantId}, ${sedeId}, ${funzionalita}, ${`t/${tenantId}/${id}`}, 'd',
          ${mime}, 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
      return id;
    };
    const diagramma = await file('piano', 'application/pdf', null);
    const imposta = (fileId: string | null) =>
      chiama('PUT', `${t}/versioni/${v}/diagramma`, amministratore, { fileId });
    expect((await imposta(diagramma)).json()).toEqual({ fileId: diagramma });
    expect((await dettaglio()).diagrammaFileId).toBe(diagramma);
    expect(codiceErrore(await imposta(await file('documenti', 'application/pdf', null)))).toBe(
      'DIAGRAMMA_NON_VALIDO',
    );
    expect(codiceErrore(await imposta(await file('piano', 'application/pdf', s1)))).toBe(
      'DIAGRAMMA_NON_VALIDO',
    );

    // Permessi e bozza.
    const dipendente = await membro('dipendente', '*');
    expect(
      (await chiama('POST', `${t}/versioni/${v}/fasi`, dipendente, { nome: 'x' })).statusCode,
    ).toBe(403);
    await admin`update piano_versione set stato = 'approvata' where id = ${v}`;
    expect(codiceErrore(await modifica(cottura.id, { nome: 'x' }))).toBe(
      'VERSIONE_NON_MODIFICABILE',
    );
    expect(codiceErrore(await imposta(null))).toBe('VERSIONE_NON_MODIFICABILE');

    const audit = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'fase_processo'`;
    expect(audit[0]?.n).toBe(5); // 3 nuove, 1 modifica, 1 eliminazione
  });
});
