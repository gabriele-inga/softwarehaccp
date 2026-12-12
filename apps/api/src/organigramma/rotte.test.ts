/**
 * F-227: organigramma generato da addetti, nomine e ruoli; lettura con `anagrafica`, sedi
 * limitate all'ambito; export PDF con le sedi di chi lo chiede.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Persona {
  nome: string;
  mansione: string | null;
  ruolo: string | null;
}
interface Organigramma {
  responsabileAziendale: (Persona & { dal: string }) | null;
  sedi: {
    id: string;
    nome: string;
    responsabile: (Persona & { dal: string }) | null;
    gruppi: { mansione: string | null; addetti: Persona[] }[];
  }[];
  senzaSede: { mansione: string | null; addetti: Persona[] }[];
}

describe('organigramma (F-227)', () => {
  it('responsabili e addetti per sede, ambito di sede, permessi ed export', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const responsabile = await membro('responsabile_haccp', [s1], 'Resp');
    const io = (await chiama('GET', `${t}/persone`, amministratore)).json<{
      membri: { utenteId: string; ruolo: string }[];
    }>();
    const utenteResp = io.membri.find((m) => m.ruolo === 'responsabile_haccp')?.utenteId;
    const addetto = async (corpo: object) =>
      (await chiama('POST', `${t}/addetti`, amministratore, corpo)).json<{ id: string }>().id;
    const titolare = await addetto({ nome: 'Anna', cognome: 'Rossi', mansione: 'Titolare' });
    const cuoco = await addetto({
      nome: 'Marco',
      cognome: 'Bianchi',
      mansione: 'Cuoco',
      sedi: [s1],
      utenteId: utenteResp,
    });
    await addetto({ nome: 'Eva', cognome: 'Neri', mansione: 'Barista', sedi: [s2] });
    await addetto({ nome: 'Ugo', cognome: 'Blu', sedi: [s1], attivo: false });
    const nomina = (corpo: object) =>
      chiama('POST', `${t}/responsabili-haccp`, amministratore, corpo);
    expect(
      (await nomina({ addettoId: titolare, sedeId: null, dal: '2026-01-01' })).statusCode,
    ).toBe(201);
    expect((await nomina({ addettoId: cuoco, sedeId: s1, dal: '2026-02-01' })).statusCode).toBe(
      201,
    );

    const res = await chiama('GET', `${t}/organigramma`, amministratore);
    expect(res.statusCode).toBe(200);
    const o = res.json<Organigramma>();
    expect(o.responsabileAziendale).toMatchObject({ nome: 'Anna Rossi', dal: '2026-01-01' });
    expect(o.senzaSede).toEqual([
      {
        mansione: 'Titolare',
        addetti: [expect.objectContaining({ nome: 'Anna Rossi', ruolo: null })],
      },
    ]);
    const sede1 = o.sedi.find((s) => s.id === s1);
    expect(sede1?.responsabile).toMatchObject({
      nome: 'Marco Bianchi',
      ruolo: 'responsabile_haccp',
    });
    // L'addetto non attivo non compare.
    expect(sede1?.gruppi).toEqual([
      {
        mansione: 'Cuoco',
        addetti: [
          {
            addettoId: cuoco,
            nome: 'Marco Bianchi',
            mansione: 'Cuoco',
            ruolo: 'responsabile_haccp',
          },
        ],
      },
    ]);
    expect(o.sedi.find((s) => s.id === s2)?.gruppi[0]?.addetti[0]?.nome).toBe('Eva Neri');

    // Chi vede solo la sede 1 non vede la sede 2.
    const vista = (await chiama('GET', `${t}/organigramma`, responsabile)).json<Organigramma>();
    expect(vista.sedi.map((s) => s.id)).toEqual([s1]);
    expect(vista.responsabileAziendale?.nome).toBe('Anna Rossi');

    // Senza anagrafica: negato.
    const dipendente = await membro('dipendente', [s1]);
    expect(codiceErrore(await chiama('GET', `${t}/organigramma`, dipendente))).toBe(
      'PERMESSO_NEGATO',
    );

    // Export PDF: dell'azienda, con le sedi di chi lo chiede.
    const pdf = await chiama('POST', `${t}/export`, amministratore, { tipo: 'organigramma' });
    expect(pdf.statusCode).toBe(202);
    const conSede = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'organigramma',
      sedeId: s1,
    });
    expect(conSede.statusCode).toBe(400);
    const consulente = await membro('consulente', [s1], 'Cons');
    const suo = await chiama('POST', `${t}/export`, consulente, { tipo: 'organigramma' });
    expect(suo.statusCode).toBe(202);
    const [riga] = await admin<{ parametri: { sedi: string[] | null } }[]>`
      select parametri from export_job where id = ${suo.json<{ id: string }>().id}`;
    expect(riga?.parametri.sedi).toEqual([s1]);
    const [tutte] = await admin<{ parametri: { sedi: string[] | null } }[]>`
      select parametri from export_job where id = ${pdf.json<{ id: string }>().id}`;
    expect(tutte?.parametri.sedi).toBeNull();
  });
});
