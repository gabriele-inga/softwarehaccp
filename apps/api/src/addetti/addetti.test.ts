/** Addetti e Responsabile HACCP (F-019): CRUD, sedi, utente collegato, storico, ambito, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Addetto {
  id: string;
  nome: string;
  sedi: string[];
  attivo: boolean;
  utente: { id: string } | null;
}
interface Elenco {
  addetti: Addetto[];
  responsabili: {
    sedeId: string | null;
    addetto: { id: string; nome: string };
    dal: string;
    al: string | null;
  }[];
}

describe('addetti', () => {
  it('CRUD con sedi, utente collegato, cessazione; ambito di sede; audit', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const crea = (u: typeof amministratore, corpo: object) =>
      chiama('POST', `${t}/addetti`, u, corpo);
    const dipendente = await membro('dipendente', [s1], 'Ahmed');
    let res = await crea(amministratore, {
      nome: 'Ahmed',
      cognome: 'Benali',
      mansione: 'Cuoco',
      sedi: [s1],
      utenteId: dipendente.id,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      nome: 'Ahmed',
      mansione: 'Cuoco',
      sedi: [s1],
      utente: { id: dipendente.id, nome: 'Ahmed' },
      attivo: true,
    });
    const ahmed = res.json<Addetto>().id;
    // Lo stesso utente non si collega a due addetti; un estraneo non si collega.
    expect(
      codiceErrore(
        await crea(amministratore, { nome: 'X', cognome: 'Y', utenteId: dipendente.id }),
      ),
    ).toBe('UTENTE_GIA_COLLEGATO');
    const altra = await azienda();
    expect(
      codiceErrore(
        await crea(amministratore, { nome: 'X', cognome: 'Y', utenteId: altra.amministratore.id }),
      ),
    ).toBe('UTENTE_NON_VALIDO');
    const luca = (
      await crea(amministratore, { nome: 'Luca', cognome: 'Verdi', sedi: [s2] })
    ).json<Addetto>().id;

    // Consulente della sede 1: vede solo gli addetti della sede 1 e assegna solo la sede 1.
    const consulente = await membro('consulente', [s1]);
    const elenco = async (u: typeof amministratore, q = '') =>
      (await chiama('GET', `${t}/addetti${q}`, u)).json<Elenco>();
    expect((await elenco(consulente)).addetti.map((a) => a.nome)).toEqual(['Ahmed']);
    expect((await crea(consulente, { nome: 'Z', cognome: 'Z', sedi: [s2] })).statusCode).toBe(404);
    expect(codiceErrore(await crea(consulente, { nome: 'Z', cognome: 'Z' }))).toBe(
      'SEDE_OBBLIGATORIA',
    );
    expect(
      (await chiama('PATCH', `${t}/addetti/${luca}`, consulente, { mansione: 'x' })).statusCode,
    ).toBe(404);
    expect((await chiama('GET', `${t}/addetti`, dipendente)).statusCode).toBe(403);

    // Cessazione: non più attivo, visibile solo con `tutti`.
    res = await chiama('PATCH', `${t}/addetti/${luca}`, amministratore, {
      dataCessazione: '2026-09-30',
    });
    expect(res.json()).toMatchObject({ attivo: false, dataCessazione: '2026-09-30' });
    expect((await elenco(amministratore)).addetti.map((a) => a.nome)).toEqual(['Ahmed']);
    expect((await elenco(amministratore, '?tutti=true')).addetti).toHaveLength(2);
    expect((await elenco(amministratore, '?q=BENA')).addetti.map((a) => a.id)).toEqual([ahmed]);

    // Isolamento: un'altra azienda non vede né modifica.
    expect(
      (await chiama('GET', `${altra.t}/addetti`, altra.amministratore)).json<Elenco>().addetti,
    ).toEqual([]);
    expect(
      (await chiama('PATCH', `${altra.t}/addetti/${ahmed}`, altra.amministratore, { nome: 'x' }))
        .statusCode,
    ).toBe(404);
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'addetto' and entita_id = ${luca}
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
  });

  it('Responsabile HACCP: storico aziendale e per sede con date dal/al', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const addetto = async (nome: string, sedi: string[]) =>
      (
        await chiama('POST', `${t}/addetti`, amministratore, { nome, cognome: 'R', sedi })
      ).json<Addetto>().id;
    const giulia = await addetto('Giulia', [s1, s2]);
    const marco = await addetto('Marco', [s1]);
    const nomina = (u: typeof amministratore, corpo: object) =>
      chiama('POST', `${t}/responsabili-haccp`, u, corpo);
    expect(
      (await nomina(amministratore, { addettoId: giulia, sedeId: null, dal: '2026-01-01' }))
        .statusCode,
    ).toBe(201);
    expect(
      codiceErrore(
        await nomina(amministratore, { addettoId: marco, sedeId: null, dal: '2026-01-01' }),
      ),
    ).toBe('DATA_NON_VALIDA');
    await nomina(amministratore, { addettoId: marco, sedeId: null, dal: '2026-06-01' });
    await nomina(amministratore, { addettoId: giulia, sedeId: s2, dal: '2026-03-01' });

    const { responsabili } = (await chiama('GET', `${t}/addetti`, amministratore)).json<Elenco>();
    const aziendali = responsabili.filter((r) => r.sedeId === null);
    expect(aziendali.map((r) => [r.addetto.nome, r.dal, r.al])).toEqual([
      ['Marco R', '2026-06-01', null],
      ['Giulia R', '2026-01-01', '2026-05-31'],
    ]);
    // La consulente della sede 1 non nomina il Responsabile aziendale né quello della sede 2 e
    // non vede lo storico della sede 2.
    const consulente = await membro('consulente', [s1]);
    expect(
      (await nomina(consulente, { addettoId: marco, sedeId: null, dal: '2026-07-01' })).statusCode,
    ).toBe(403);
    expect(
      (await nomina(consulente, { addettoId: marco, sedeId: s2, dal: '2026-07-01' })).statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${t}/addetti`, consulente))
        .json<Elenco>()
        .responsabili.some((r) => r.sedeId === s2),
    ).toBe(false);
    const voci = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log where entita_tipo = 'responsabile_haccp' and azione = 'nomina'
        and tenant_id = (select tenant_id from addetto where id = ${giulia})`;
    expect(voci[0]?.n).toBe(3);
  });
});
