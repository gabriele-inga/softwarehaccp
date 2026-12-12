/**
 * Import/export CSV di schede e ricette (F-312): anteprima con errori per riga, conferma tutto
 * o niente, esistenti saltate senza `sovrascrivi`, audit, formula injection, permessi.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Esito {
  righe: { riga: number; nome: string; stato: string; errori: string[] }[];
  errori: string[];
  applicato: boolean;
  create: number;
  aggiornate: number;
  saltate: number;
}

describe('CSV di materie prime e ricette (F-312)', () => {
  it('schede: anteprima, conferma, esistenti saltate o sovrascritte, export, audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    // Una materia già presente, con scheda.
    const burro = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Burro' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/materie-prime/${burro}/scheda`, amministratore, {
      allergeni: ['latte'],
    });
    const importa = (csv: string, extra: object = {}) =>
      chiama('POST', `${t}/materie-prime/importa`, amministratore, { csv, ...extra });
    const csv =
      'nome;allergeni;tracce;energia_kj;costo_acquisto;costo_unita\n' +
      'Farina 00;glutine;soia;1450;0,90;kg\n' +
      'burro;latte;;3000;;\n';

    const anteprima = (await importa(csv)).json<Esito>();
    expect(anteprima).toMatchObject({ applicato: false, create: 0, errori: [] });
    expect(anteprima.righe.map((r) => [r.nome, r.stato, r.errori])).toEqual([
      ['Farina 00', 'nuova', []],
      ['burro', 'esistente', []],
    ]);
    // L'anteprima non scrive nulla.
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from materia_prima where tenant_id = ${tenantId}`;
    expect(conta?.n).toBe(1);

    // Riga errata: niente viene applicato anche con la conferma.
    const errato = (await importa(`${csv}Uova;uova;uova;;;\n`, { conferma: true })).json<Esito>();
    expect(errato.applicato).toBe(false);
    expect(errato.righe[2]?.errori).toEqual(['tracce già tra gli allergeni (uova)']);

    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 1, aggiornate: 0, saltate: 1 });
    const schede = (await chiama('GET', `${t}/materie-prime/schede`, amministratore)).json<{
      schede: { nome: string; allergeni: string[]; nutrienti: object; costoAcquisto: number }[];
    }>().schede;
    expect(schede.find((s) => s.nome === 'Farina 00')).toMatchObject({
      allergeni: ['glutine'],
      nutrienti: { energia_kj: 1450 },
      costoAcquisto: 0.9,
    });
    // Burro saltato: scheda invariata (nessun nutriente).
    expect(schede.find((s) => s.nome === 'Burro')?.nutrienti).toEqual({});
    const sovra = (await importa(csv, { conferma: true, sovrascrivi: true })).json<Esito>();
    expect(sovra).toMatchObject({ applicato: true, create: 0, aggiornate: 2, saltate: 0 });

    // Export reimportabile, con le celle formula neutralizzate.
    await chiama('PATCH', `${t}/materie-prime/${burro}`, amministratore, { nome: '=Burro' });
    const esp = await chiama('GET', `${t}/materie-prime/schede.csv`, amministratore);
    expect(esp.statusCode).toBe(200);
    expect(esp.headers['content-type']).toContain('text/csv');
    expect(esp.body).toContain("'=Burro;latte;");
    expect(esp.body).toContain('Farina 00;glutine;soia;100g;1450;');
    const reimport = (await importa(esp.body)).json<Esito>();
    expect(reimport.righe.map((r) => [r.nome, r.stato])).toEqual([
      ['=Burro', 'esistente'],
      ['Farina 00', 'esistente'],
    ]);

    const voci = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
       where tenant_id = ${tenantId} and dopo->>'origine' = 'import CSV' order by progressivo`;
    expect(voci.map((v) => `${v.entita_tipo}:${v.azione}`)).toEqual([
      'materia_prima:crea',
      'materia_prima_scheda:crea',
      'materia_prima_scheda:modifica',
      'materia_prima_scheda:modifica',
    ]);
    expect((await importa('allergeni\nlatte\n')).json<Esito>().errori).toEqual([
      'Manca la colonna «nome»',
    ]);
  });

  it('ricette: semilavorati dal file, composizione, cicli bloccati, export', async () => {
    const { t, tenantId, amministratore } = await azienda();
    for (const nome of ['Farina', 'Mozzarella'])
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome });
    const importa = (csv: string, extra: object = {}) =>
      chiama('POST', `${t}/ricette/importa`, amministratore, { csv, ...extra });
    const csv =
      'ricetta;tipo;resa_percentuale;ingrediente;quantita;unita\n' +
      'Pizza;prodotto;90;Impasto;250;g\n' +
      'Pizza;prodotto;90;Mozzarella;125;g\n' +
      'Impasto;semilavorato;;Farina;1;kg\n';
    const a = (await importa(csv)).json<Esito>();
    expect(a.righe.map((r) => [r.nome, r.stato, r.errori])).toEqual([
      ['Pizza', 'nuova', []],
      ['Impasto', 'nuova', []],
    ]);
    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 2 });
    const elenco = (await chiama('GET', `${t}/ricette`, amministratore)).json<{
      ricette: { id: string; nome: string; tipo: string; resaPercentuale: number | null }[];
    }>().ricette;
    const pizza = elenco.find((r) => r.nome === 'Pizza');
    expect(pizza).toMatchObject({ tipo: 'prodotto', resaPercentuale: 90 });
    const dett = (await chiama('GET', `${t}/ricette/${pizza?.id ?? ''}`, amministratore)).json<{
      composizione: { nome: string; quantita: number; unita: string }[];
    }>();
    expect(dett.composizione.map((c) => [c.nome, c.quantita, c.unita])).toEqual([
      ['Impasto', 250, 'g'],
      ['Mozzarella', 125, 'g'],
    ]);

    // Ingrediente ignoto: errore della riga. Ciclo tra ricette esistenti: niente applicato.
    expect(
      (await importa('ricetta;ingrediente;quantita;unita\nTorta;Zucchero;1;kg\n')).json<Esito>()
        .righe[0]?.errori,
    ).toEqual(['«Zucchero»: né materia prima né ricetta']);
    const ciclo = await importa(
      'ricetta;tipo;ingrediente;quantita;unita\nImpasto;semilavorato;Pizza;1;g\n',
      {
        conferma: true,
        sovrascrivi: true,
      },
    );
    expect(codiceErrore(ciclo)).toBe('CICLO_RICETTA');
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from ricetta_ingrediente ri join ricetta r on r.id = ri.ricetta_id
       where r.tenant_id = ${tenantId} and r.nome = 'Impasto'`;
    expect(conta?.n).toBe(1);

    const esp = await chiama('GET', `${t}/ricette/esporta.csv`, amministratore);
    expect(esp.statusCode).toBe(200);
    expect(esp.body).toContain('Pizza;prodotto;90;;;Impasto;250;g');
    expect(esp.body).toContain('Impasto;semilavorato;;;;Farina;1;kg');
    // Reimport senza sovrascrivere: tutto saltato.
    expect((await importa(esp.body, { conferma: true })).json<Esito>()).toMatchObject({
      applicato: true,
      create: 0,
      saltate: 2,
    });
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const dipendente = await a.membro('dipendente', [a.s1]);
    await chiama('POST', `${b.t}/materie-prime`, b.amministratore, { nome: 'Segreta' });
    for (const url of ['/materie-prime/importa', '/ricette/importa'])
      expect(
        (await chiama('POST', `${a.t}${url}`, dipendente, { csv: 'nome\nX\n' })).statusCode,
      ).toBe(403);
    // L'altra azienda non si vede: il nome è «nuovo» anche se esiste in B.
    const r = (
      await chiama('POST', `${a.t}/materie-prime/importa`, a.amministratore, {
        csv: 'nome\nSegreta\n',
      })
    ).json<Esito>();
    expect(r.righe[0]?.stato).toBe('nuova');
    const esp = await chiama('GET', `${a.t}/materie-prime/schede.csv`, a.amministratore);
    expect(esp.body).not.toContain('Segreta');
  });
});
