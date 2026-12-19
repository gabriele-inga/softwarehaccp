/**
 * Export e import CSV dell'anagrafica delle materie prime (F-283): anteprima senza scritture,
 * conferma tutto o niente, esistenti saltate o aggiornate, mai cancellate; fornitori per nome;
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
interface Materia {
  id: string;
  nome: string;
  categoria: string | null;
  unita: string | null;
  fornitori: string[];
  attiva: boolean;
  durataGiorni: number | null;
}

describe('CSV delle materie prime (F-283)', () => {
  it('anteprima, conferma, esistenti saltate o aggiornate, export reimportabile, audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const altra = await azienda();
    const fornitore = async (ragioneSociale: string, a = { t, amministratore }) =>
      (await chiama('POST', `${a.t}/fornitori`, a.amministratore, { ragioneSociale })).json<{
        id: string;
      }>().id;
    const latteria = await fornitore('Latteria Rossi');
    const mulino = await fornitore('Mulino Bianchi, F.lli');
    await fornitore('Fornitore Altrui', altra);
    const burro = (
      await chiama('POST', `${t}/materie-prime`, amministratore, {
        nome: 'Burro',
        categoria: 'Latticini',
        fornitori: [latteria],
      })
    ).json<Materia>().id;
    const importa = (csv: string, extra: object = {}) =>
      chiama('POST', `${t}/materie-prime/anagrafica/importa`, amministratore, { csv, ...extra });
    const materie = async (a = { t, amministratore }) =>
      (await chiama('GET', `${a.t}/materie-prime?tutte=true`, a.amministratore)).json<{
        materie: Materia[];
      }>().materie;
    const csv =
      'Nome;Unità;Fornitori;Durata in giorni\n' +
      'Farina 00;kg;"Mulino Bianchi, F.lli | latteria rossi";180\n' +
      'BURRO;kg;;30\n';

    const anteprima = (await importa(csv)).json<Esito>();
    expect(anteprima).toMatchObject({ applicato: false, create: 0, errori: [] });
    expect(anteprima.righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Farina 00', 'nuova', []],
      [3, 'BURRO', 'esistente', []],
    ]);
    expect(await materie()).toHaveLength(1);

    // Fornitore di un'altra azienda o inesistente, durata non intera: niente viene applicato.
    const errato = (
      await importa(
        'Nome;Fornitori;Durata in giorni\nUova;Fornitore Altrui;\nSale;;2,5\n;;\nOlio;;0\n',
        { conferma: true },
      )
    ).json<Esito>();
    expect(errato.applicato).toBe(false);
    expect(errato.righe.map((r) => r.errori)).toEqual([
      ['Fornitori: «Fornitore Altrui» non è tra i fornitori'],
      ['Durata in giorni: scrivi un numero intero di giorni'],
      [expect.stringMatching(/^Durata in giorni: /)],
    ]);
    expect(await materie()).toHaveLength(1);

    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 1, aggiornate: 0, saltate: 1 });
    let elenco = await materie();
    const farina = elenco.find((m) => m.nome === 'Farina 00');
    expect(farina).toMatchObject({ unita: 'kg', durataGiorni: 180, attiva: true });
    expect([...(farina?.fornitori ?? [])].sort()).toEqual([mulino, latteria].sort());
    expect(elenco.find((m) => m.id === burro)).toMatchObject({ nome: 'Burro', unita: null });

    // Con «aggiorna»: solo le colonne del file (la categoria resta), niente doppioni.
    await chiama('PATCH', `${t}/materie-prime/${burro}`, amministratore, { attiva: false });
    const sovra = (await importa(csv, { conferma: true, sovrascrivi: true })).json<Esito>();
    expect(sovra).toMatchObject({ applicato: true, create: 0, aggiornate: 2, saltate: 0 });
    elenco = await materie();
    expect(elenco).toHaveLength(2);
    expect(elenco.find((m) => m.id === burro)).toMatchObject({
      nome: 'BURRO',
      categoria: 'Latticini',
      unita: 'kg',
      fornitori: [],
      durataGiorni: 30,
      attiva: false,
    });

    // Il file esportato si ricarica così com'è.
    const esportato = await chiama('GET', `${t}/materie-prime/anagrafica.csv`, amministratore);
    expect(esportato.body).toContain('Nome;Categoria;Unità;Fornitori;Durata in giorni;Attiva');
    expect(esportato.body).toContain('BURRO;Latticini;kg;;30;no');
    const giro = (
      await importa(esportato.body, { conferma: true, sovrascrivi: true })
    ).json<Esito>();
    expect(giro).toMatchObject({ applicato: true, create: 0, aggiornate: 2, errori: [] });
    expect((await materie()).find((m) => m.nome === 'Farina 00')?.fornitori).toHaveLength(2);

    // L'altra azienda non è stata toccata.
    expect(await materie(altra)).toHaveLength(0);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'materia_prima'
         and (dopo->>'origine' = 'import CSV' or azione = 'export')
       order by id`;
    expect(voci.map((v) => v.azione)).toEqual([
      'crea',
      'modifica',
      'modifica',
      'export',
      'modifica',
      'modifica',
    ]);
  });

  it('importa solo chi può creare una materia prima a mano', async () => {
    const { t, s1, membro } = await azienda();
    const csv = 'Nome\nMateria X\n';
    for (const ruolo of ['dipendente', 'responsabile_haccp'] as const) {
      const utente = await membro(ruolo, [s1]);
      const r = await chiama('POST', `${t}/materie-prime/anagrafica/importa`, utente, {
        csv,
        conferma: true,
      });
      expect(r.statusCode).toBe(403);
    }
    const altra = await azienda();
    expect(
      (
        await chiama('POST', `${t}/materie-prime/anagrafica/importa`, altra.amministratore, {
          csv,
          conferma: true,
        })
      ).statusCode,
    ).toBeGreaterThanOrEqual(403);
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from materia_prima where nome = 'Materia X'`;
    expect(conta?.n).toBe(0);
  });
});
