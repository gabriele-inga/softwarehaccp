/** Revisioni del piano (F-064): workflow con firma, snapshot, copia profonda, confronto, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dettaglio {
  piano: { versione: { id: string; numero: number; stato: string } };
  sezioni: { id: string; titolo: string; contenuto: string }[];
  fasi: { id: string; nome: string; precedenti: string[]; posizione?: unknown }[];
  puntiCritici: { codice: string; faseId: string }[];
  versioni: { id: string; numero: number; stato: string; hashSnapshot: string | null }[];
  versioneInVigoreId: string | null;
  modificabile: boolean;
}

describe('revisioni del piano', () => {
  it('bozza → in approvazione → approvata con firma; nuova revisione copiata; confronto', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const v1 = piano.versione.id;
    const dettaglio = async (versione?: string) =>
      (
        await chiama(
          'GET',
          `${t}/piani/${piano.id}${versione ? `?versione=${versione}` : ''}`,
          amministratore,
        )
      ).json<Dettaglio>();
    // Contenuto della prova (testi segnaposto del consulente).
    const f1 = (
      await chiama('POST', `${t}/versioni/${v1}/fasi`, amministratore, { nome: 'Ricevimento' })
    ).json<{ id: string }>().id;
    await chiama('POST', `${t}/versioni/${v1}/fasi`, amministratore, {
      nome: 'Cottura',
      precedenti: [f1],
    });
    await chiama('POST', `${t}/versioni/${v1}/punti-critici`, amministratore, {
      faseId: f1,
      tipo: 'CP',
      codice: 'CP1',
    });
    // F-096: posizione nel diagramma (validata) che passa allo snapshot e alla nuova versione.
    const sposta = (versione: string, fase: string, posizione: unknown) =>
      chiama('PATCH', `${t}/versioni/${versione}/fasi/${fase}`, amministratore, { posizione });
    expect((await sposta(v1, f1, { x: 10, y: 99999 })).statusCode).toBe(400);
    expect((await sposta(v1, f1, { x: 300, y: 40 })).json()).toMatchObject({
      posizione: { x: 300, y: 40 },
    });

    const firma = async (u: Utente, versioneId: string, azione: string) =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'piano_versione',
          entitaId: versioneId,
          azione,
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const esito = (u: Utente, versioneId: string, corpo: object) =>
      chiama('POST', `${t}/versioni/${versioneId}/esito`, u, corpo);

    // Non si approva una bozza; si invia, poi la versione non è più modificabile.
    expect(
      codiceErrore(
        await esito(amministratore, v1, {
          esito: 'approvata',
          firmaId: await firma(amministratore, v1, 'approva'),
        }),
      ),
    ).toBe('STATO_NON_VALIDO');
    expect(
      (
        await chiama('POST', `${t}/versioni/${v1}/invia`, amministratore, { note: 'Prima stesura' })
      ).json(),
    ).toMatchObject({ stato: 'in_approvazione', noteRevisione: 'Prima stesura' });
    expect(
      codiceErrore(await chiama('POST', `${t}/versioni/${v1}/fasi`, amministratore, { nome: 'x' })),
    ).toBe('VERSIONE_NON_MODIFICABILE');

    // Chi non ha il flag A (Consulente) non approva; la firma deve essere sulla versione.
    const consulente = await membro('consulente', '*');
    // F-402: chi non ha il flag A non firma nemmeno (403), quindi non approva.
    const firmaConsulente = await chiama('POST', `${t}/firme`, consulente, {
      entitaTipo: 'piano_versione',
      entitaId: v1,
      azione: 'approva',
      password: 'una-password-lunga-1',
    });
    expect(firmaConsulente.statusCode).toBe(403);
    expect(
      (
        await esito(consulente, v1, {
          esito: 'approvata',
          firmaId: '00000000-0000-4000-8000-000000000000',
        })
      ).statusCode,
    ).toBe(403);
    expect(
      codiceErrore(
        await esito(amministratore, v1, {
          esito: 'approvata',
          firmaId: await firma(amministratore, v1, 'rifiuta'),
        }),
      ),
    ).toBe('FIRMA_OBBLIGATORIA');
    const ok = await esito(amministratore, v1, {
      esito: 'approvata',
      firmaId: await firma(amministratore, v1, 'approva'),
    });
    expect(ok.json()).toMatchObject({ stato: 'approvata', hashSnapshot: expect.any(String) });

    // Lo snapshot è immutabile anche a livello di database.
    await expect(
      admin`update piano_versione set snapshot = '{}'::jsonb where id = ${v1}`,
    ).rejects.toThrow(/immutabile/);

    // Nuova revisione: copia profonda (fasi con i predecessori, punti critici).
    const r2 = await chiama('POST', `${t}/piani/${piano.id}/versioni`, amministratore, {
      note: 'Aggiornamento',
    });
    expect(r2.json()).toMatchObject({ numero: 2, stato: 'bozza' });
    expect(
      codiceErrore(await chiama('POST', `${t}/piani/${piano.id}/versioni`, amministratore, {})),
    ).toBe('REVISIONE_APERTA');
    let d = await dettaglio();
    const v2 = d.piano.versione.id;
    expect(d.piano.versione.numero).toBe(2);
    expect(d.modificabile).toBe(true);
    expect(d.versioneInVigoreId).toBe(v1);
    const [ric, cot] = d.fasi;
    expect(cot?.precedenti).toEqual([ric?.id]);
    expect(ric?.posizione).toEqual({ x: 300, y: 40 });
    const [snap] = await admin<{ snapshot: { fasi: { posizione: unknown }[] } }[]>`
      select snapshot from piano_versione where id = ${v1}`;
    expect(snap?.snapshot.fasi[0]?.posizione).toEqual({ x: 300, y: 40 });
    expect(ric?.id).not.toBe(f1);
    expect(d.puntiCritici).toMatchObject([{ codice: 'CP1', faseId: ric?.id }]);

    // Modifiche nella bozza e confronto con la versione approvata.
    await chiama('POST', `${t}/versioni/${v2}/fasi`, amministratore, { nome: 'Servizio' });
    // Spostare una fase non è una modifica nel confronto.
    await sposta(v2, ric?.id ?? '', { x: 500, y: 40 });
    const sezione = d.sezioni[0];
    await chiama('PATCH', `${t}/versioni/${v2}/sezioni/${sezione?.id ?? ''}`, amministratore, {
      contenuto: 'Testo nuovo',
    });
    const confronto = (
      await chiama('GET', `${t}/piani/${piano.id}/confronto?da=${v1}&a=${v2}`, amministratore)
    ).json<{ fasi: { aggiunte: string[] }; sezioni: { modificate: string[] } }>();
    expect(confronto.fasi.aggiunte).toEqual(['Servizio']);
    expect(confronto.sezioni.modificate).toEqual([sezione?.titolo]);

    // Rifiuto con motivo; poi una nuova revisione e l'approvazione supera la v1.
    await chiama('POST', `${t}/versioni/${v2}/invia`, amministratore, {});
    expect(
      (
        await esito(amministratore, v2, {
          esito: 'rifiutata',
          firmaId: await firma(amministratore, v2, 'rifiuta'),
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await esito(amministratore, v2, {
          esito: 'rifiutata',
          firmaId: await firma(amministratore, v2, 'rifiuta'),
          nota: 'Manca la fase di raffreddamento',
        })
      ).json(),
    ).toMatchObject({ stato: 'rifiutata', notaRifiuto: 'Manca la fase di raffreddamento' });
    const v3 = (await chiama('POST', `${t}/piani/${piano.id}/versioni`, amministratore, {})).json<{
      id: string;
    }>().id;
    // La v3 riparte dall'approvata (v1): niente "Servizio".
    expect((await dettaglio(v3)).fasi.map((f) => f.nome)).toEqual(['Ricevimento', 'Cottura']);
    await chiama('POST', `${t}/versioni/${v3}/invia`, amministratore, {});
    await esito(amministratore, v3, {
      esito: 'approvata',
      firmaId: await firma(amministratore, v3, 'approva'),
    });
    d = await dettaglio();
    expect(d.versioni.map((v) => [v.numero, v.stato])).toEqual([
      [3, 'approvata'],
      [2, 'rifiutata'],
      [1, 'superata'],
    ]);
    expect(d.versioneInVigoreId).toBe(v3);
    const transizioni = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_tipo = 'piano_versione'
        and azione in ('crea', 'invia', 'approva', 'rifiuta') order by id`;
    expect(transizioni.map((a) => a.azione)).toEqual([
      'invia',
      'approva',
      'crea',
      'invia',
      'rifiuta',
      'crea',
      'invia',
      'approva',
    ]);
  });
});
