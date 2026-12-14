/**
 * F-230: Regione dell'azienda e adempimenti regionali; lettura con `formazione`, modifica solo
 * con `config_registri` in gestione; allegato `documenti` dell'azienda; audit; nessun precarico.
 */
import { dataLocale } from '@haccp/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Profilo {
  regione: string | null;
  adempimenti: { id: string; titolo: string; statoScadenza: string; attivo: boolean }[];
}

const file = async (tenantId: string, funzionalita: string, sedeId: string | null = null) => {
  const id = randomUUID();
  const [u] = await admin<{ id: string }[]>`select id from utente limit 1`;
  await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
    values (${id}, ${tenantId}, ${sedeId}, ${funzionalita}, ${`t/${tenantId}/${id}`}, 'delibera.pdf', 'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${u?.id ?? ''})`;
  return id;
};

describe('profilo regionale (F-230)', () => {
  it('regione, adempimenti con scadenza e allegato, permessi e audit', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const vuoto = (await chiama('GET', `${t}/profilo-regionale`, amministratore)).json<Profilo>();
    // Nessun requisito precaricato.
    expect(vuoto).toEqual({ regione: null, adempimenti: [] });

    expect(
      (await chiama('PUT', `${t}/profilo-regionale`, amministratore, { regione: 'toscana' }))
        .statusCode,
    ).toBe(200);
    expect(
      (await chiama('PUT', `${t}/profilo-regionale`, amministratore, { regione: 'atlantide' }))
        .statusCode,
    ).toBe(400);
    await chiama('PUT', `${t}/profilo-regionale`, amministratore, { regione: 'emilia_romagna' });

    const allegato = await file(tenantId, 'documenti');
    const nuovo = (corpo: object, u = amministratore) =>
      chiama('POST', `${t}/adempimenti-regionali`, u, corpo);
    const domani = dataLocale(new Date(Date.now() + 86_400_000));
    const res = await nuovo({
      tipo: 'formazione',
      titolo: 'Aggiornamento formazione alimentaristi',
      fonte: 'Delibera di esempio',
      link: 'https://www.regione.example/atto',
      fileId: allegato,
      scadeIl: domani,
      preavvisoGiorni: 30,
    });
    expect(res.statusCode).toBe(201);
    const a = res.json<{ id: string; statoScadenza: string; fileId: string }>();
    expect(a).toMatchObject({ statoScadenza: 'in_scadenza', fileId: allegato });
    expect(
      codiceErrore(await nuovo({ tipo: 'adempimento', titolo: 'X', link: 'javascript:1' })),
    ).toBe('VALIDAZIONE');
    // Allegato di un'altra funzionalità o di una sede: rifiutato.
    for (const f of [await file(tenantId, 'formazione'), await file(tenantId, 'documenti', s1)])
      expect(codiceErrore(await nuovo({ tipo: 'adempimento', titolo: 'X', fileId: f }))).toBe(
        'FILE_NON_VALIDO',
      );

    // Il Dipendente legge (avvio, formazione) ma non modifica.
    const dipendente = await membro('dipendente', [s1]);
    const letto = (await chiama('GET', `${t}/profilo-regionale`, dipendente)).json<Profilo>();
    expect(letto.regione).toBe('emilia_romagna');
    expect(letto.adempimenti.map((x) => x.titolo)).toEqual([
      'Aggiornamento formazione alimentaristi',
    ]);
    expect(codiceErrore(await nuovo({ tipo: 'adempimento', titolo: 'X' }, dipendente))).toBe(
      'PERMESSO_NEGATO',
    );
    // Il Responsabile HACCP (config_registri in scrittura) non modifica; il Consulente sì.
    const responsabile = await membro('responsabile_haccp', '*', 'Resp');
    expect(
      codiceErrore(
        await chiama('PUT', `${t}/profilo-regionale`, responsabile, { regione: 'lazio' }),
      ),
    ).toBe('PERMESSO_NEGATO');
    const consulente = await membro('consulente', '*', 'Cons');
    expect((await nuovo({ tipo: 'adempimento', titolo: 'SCIA' }, consulente)).statusCode).toBe(201);

    // Disattivazione: sparisce dall'elenco, resta con `tutti`.
    const off = await chiama('PATCH', `${t}/adempimenti-regionali/${a.id}`, amministratore, {
      attivo: false,
    });
    expect(off.json<{ attivo: boolean }>().attivo).toBe(false);
    const attivi = (await chiama('GET', `${t}/profilo-regionale`, amministratore)).json<Profilo>();
    expect(attivi.adempimenti.map((x) => x.titolo)).toEqual(['SCIA']);
    const tutti = (
      await chiama('GET', `${t}/profilo-regionale?tutti=true`, amministratore)
    ).json<Profilo>();
    expect(tutti.adempimenti).toHaveLength(2);

    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log where tenant_id = ${tenantId}
        and entita_tipo in ('profilo_regionale', 'adempimento_regionale') order by id`;
    expect(voci.map((v) => `${v.azione} ${v.entita_tipo}`)).toEqual([
      'crea profilo_regionale',
      'modifica profilo_regionale',
      'crea adempimento_regionale',
      'crea adempimento_regionale',
      'modifica adempimento_regionale',
    ]);
  });
});
