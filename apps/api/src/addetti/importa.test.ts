/**
 * Export e import CSV degli addetti (F-282): anteprima senza scritture, conferma tutto o niente,
 * esistenti saltati o aggiornati, mai cancellati; sedi per nome e solo quelle che si gestiscono;
 * permessi, isolamento tra aziende, audit.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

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
interface Addetto {
  id: string;
  nome: string;
  cognome: string;
  mansione: string | null;
  sedi: string[];
  attivo: boolean;
  dataCessazione: string | null;
}

describe('CSV degli addetti (F-282)', () => {
  it('anteprima, conferma, esistenti saltati o aggiornati, export reimportabile, audit', async () => {
    const { t, tenantId, s1, s2, amministratore } = await azienda();
    const altra = await azienda();
    const anna = (
      await chiama('POST', `${t}/addetti`, amministratore, {
        nome: 'Anna',
        cognome: 'Rossi',
        mansione: 'Cuoca',
        sedi: [s1],
      })
    ).json<Addetto>().id;
    await chiama('POST', `${altra.t}/addetti`, altra.amministratore, {
      nome: 'Luca',
      cognome: 'Verdi',
    });
    const importa = (csv: string, extra: object = {}, chi = amministratore) =>
      chiama('POST', `${t}/addetti/importa`, chi, { csv, ...extra });
    const addetti = async (a = { t, amministratore }) =>
      (await chiama('GET', `${a.t}/addetti?tutti=true`, a.amministratore)).json<{
        addetti: Addetto[];
      }>().addetti;
    const csv =
      'Nome;Cognome;Mansione;Sedi;Data di cessazione\n' +
      'Luca;Verdi;Cameriere;S1, s2;\n' +
      'anna;ROSSI;Capo cuoca;S2;30/11/2026\n';

    const anteprima = (await importa(csv)).json<Esito>();
    expect(anteprima).toMatchObject({ applicato: false, create: 0, errori: [] });
    expect(anteprima.righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Luca Verdi', 'nuova', []],
      [3, 'anna ROSSI', 'esistente', []],
    ]);
    expect(await addetti()).toHaveLength(1);

    // Sede sconosciuta, cognome mancante, data errata, riga ripetuta: niente viene applicato.
    const errato = (
      await importa(
        'Nome;Cognome;Sedi;Data di cessazione\n' +
          'Uno;Bianchi;Luna;\n' +
          'Due;;;\n' +
          'Tre;Neri;;31/02/2026\n' +
          'UNO;bianchi;;\n',
        { conferma: true },
      )
    ).json<Esito>();
    expect(errato.applicato).toBe(false);
    expect(errato.righe.map((r) => r.errori)).toEqual([
      ['Sedi: «Luna» non è tra le sedi che puoi gestire'],
      ['Cognome: Campo obbligatorio'],
      ['Data di cessazione: data non valida (gg/mm/aaaa)'],
      ['riga ripetuta nel file'],
    ]);
    expect(await addetti()).toHaveLength(1);

    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 1, aggiornate: 0, saltate: 1 });
    let elenco = await addetti();
    const luca = elenco.find((a) => a.nome === 'Luca');
    expect(luca).toMatchObject({ mansione: 'Cameriere', attivo: true, dataCessazione: null });
    expect([...(luca?.sedi ?? [])].sort()).toEqual([s1, s2].sort());
    expect(elenco.find((a) => a.id === anna)).toMatchObject({ mansione: 'Cuoca', sedi: [s1] });

    // Con «aggiorna»: la data di cessazione rende l'addetto non attivo, come dal modulo.
    const sovra = (await importa(csv, { conferma: true, sovrascrivi: true })).json<Esito>();
    expect(sovra).toMatchObject({ applicato: true, create: 0, aggiornate: 2, saltate: 0 });
    elenco = await addetti();
    expect(elenco).toHaveLength(2);
    expect(elenco.find((a) => a.id === anna)).toMatchObject({
      nome: 'anna',
      cognome: 'ROSSI',
      mansione: 'Capo cuoca',
      sedi: [s2],
      attivo: false,
      dataCessazione: '2026-11-30',
    });
    // Colonne assenti: sedi e mansione restano.
    await importa('Nome;Cognome\nLuca;Verdi\n', { conferma: true, sovrascrivi: true });
    expect((await addetti()).find((a) => a.nome === 'Luca')).toMatchObject({
      mansione: 'Cameriere',
    });
    expect((await addetti()).find((a) => a.nome === 'Luca')?.sedi).toHaveLength(2);

    // Il file esportato si ricarica così com'è.
    const esportato = await chiama('GET', `${t}/addetti.csv`, amministratore);
    expect(esportato.body).toContain(
      'Nome;Cognome;Mansione;Sedi;Data di cessazione;Attivo;Utente collegato',
    );
    expect(esportato.body).toContain('anna;ROSSI;Capo cuoca;S2;30/11/2026;no;');
    const giro = (await importa(esportato.body)).json<Esito>();
    expect(giro.errori).toEqual([]);
    expect(giro.righe.map((r) => [r.stato, r.errori])).toEqual([
      ['esistente', []],
      ['esistente', []],
    ]);

    // L'altra azienda non è stata toccata.
    expect((await addetti(altra)).map((a) => a.nome)).toEqual(['Luca']);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'addetto'
         and (dopo->>'origine' = 'import CSV' or azione = 'export')
       order by id`;
    expect(voci.map((v) => v.azione)).toEqual([
      'crea',
      'modifica',
      'modifica',
      'modifica',
      'export',
    ]);
  });

  it('permessi: chi gestisce una sola sede importa solo lì; gli altri no', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    await chiama('POST', `${t}/addetti`, amministratore, {
      nome: 'Marta',
      cognome: 'Blu',
      sedi: [],
    });
    const consulente = await membro('consulente', [s1]);
    const importa = (csv: string, chi: typeof amministratore) =>
      chiama('POST', `${t}/addetti/importa`, chi, { csv, conferma: true, sovrascrivi: true });
    const limitato = (
      await importa('Nome;Cognome;Sedi\nPio;Gialli;S2\nUgo;Viola;\nEva;Rosa;S1\n', consulente)
    ).json<Esito>();
    expect(limitato.applicato).toBe(false);
    expect(limitato.righe.map((r) => r.errori)).toEqual([
      ['Sedi: «S2» non è tra le sedi che puoi gestire'],
      ['Sedi: indica almeno una delle tue sedi'],
      [],
    ]);
    const ok = (await importa('Nome;Cognome;Sedi\nEva;Rosa;S1\n', consulente)).json<Esito>();
    expect(ok).toMatchObject({ applicato: true, create: 1 });

    const dipendente = await membro('dipendente', [s1]);
    expect((await importa('Nome;Cognome\nX;Y\n', dipendente)).statusCode).toBe(403);
    expect((await chiama('GET', `${t}/addetti.csv`, dipendente)).statusCode).toBe(403);
    const altra = await azienda();
    expect(
      (await importa('Nome;Cognome\nX;Y\n', altra.amministratore)).statusCode,
    ).toBeGreaterThanOrEqual(403);
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from addetto where nome = 'X' and cognome = 'Y'`;
    expect(conta?.n).toBe(0);
  });
});
