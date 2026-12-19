/**
 * Export e import CSV dei fornitori (F-280): anteprima senza scritture, conferma tutto o niente,
 * esistenti saltati o aggiornati, mai cancellati; permessi, isolamento tra aziende, audit, una
 * sola proposta di aggiornamento del piano per file.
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
interface Fornitore {
  id: string;
  ragioneSociale: string;
  partitaIva: string | null;
  categorie: string[];
  contatti: { referente: string | null; telefono: string | null; email: string | null };
  origineAnimale: boolean;
  numeroVerificatoIl: string | null;
  trasporto: string | null;
  note: string | null;
  attivo: boolean;
}

describe('CSV dei fornitori (F-280)', () => {
  it('anteprima, conferma, esistenti saltati o aggiornati, export reimportabile, audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const altra = await azienda();
    const latteria = (
      await chiama('POST', `${t}/fornitori`, amministratore, {
        ragioneSociale: 'Latteria Rossi',
        partitaIva: '12345678903',
        categorie: ['Latticini'],
        contatti: { telefono: '051 123456', referente: 'Anna' },
      })
    ).json<Fornitore>().id;
    await chiama('POST', `${altra.t}/fornitori`, altra.amministratore, {
      ragioneSociale: 'Ortofrutta Verdi',
    });
    const importa = (csv: string, extra: object = {}) =>
      chiama('POST', `${t}/fornitori/importa`, amministratore, { csv, ...extra });
    const fornitori = async (a = { t, amministratore }) =>
      (await chiama('GET', `${a.t}/fornitori?tutti=true`, a.amministratore)).json<{
        fornitori: Fornitore[];
      }>().fornitori;
    const csv =
      'Ragione sociale;Partita IVA;Categorie;Email;Origine animale;Numero verificato il;Trasporto\n' +
      'Ortofrutta Verdi;;Frutta, Verdura;ordini@verdi.example;no;;vettore\n' +
      'Latteria Rossi S.r.l.;IT 123 456 789 03;Latticini|Formaggi;info@rossi.example;sì;03/11/2026;proprio\n';

    const anteprima = (await importa(csv)).json<Esito>();
    expect(anteprima).toMatchObject({ applicato: false, create: 0, errori: [] });
    expect(anteprima.righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Ortofrutta Verdi', 'nuova', []],
      [3, 'Latteria Rossi S.r.l.', 'esistente', []],
    ]);
    expect(await fornitori()).toHaveLength(1);

    // Righe errate: niente viene applicato anche con la conferma.
    const errato = (
      await importa(
        'Ragione sociale;Partita IVA;Email;Origine animale;Numero verificato il;Trasporto\n' +
          'Uno;123;;;;\n' +
          'Due;;non-email;forse;31/02/2026;aereo\n',
        { conferma: true },
      )
    ).json<Esito>();
    expect(errato.applicato).toBe(false);
    expect(errato.righe.map((r) => r.errori)).toEqual([
      ['Partita IVA: Partita IVA non valida'],
      [
        'Origine animale: scrivi sì oppure no',
        'Numero verificato il: data non valida (gg/mm/aaaa)',
        'Email: Email non valida',
        'Trasporto: valore non ammesso',
      ],
    ]);
    expect(await fornitori()).toHaveLength(1);

    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 1, aggiornate: 0, saltate: 1 });
    let elenco = await fornitori();
    expect(elenco.find((f) => f.ragioneSociale === 'Ortofrutta Verdi')).toMatchObject({
      categorie: ['Frutta', 'Verdura'],
      contatti: { email: 'ordini@verdi.example' },
      origineAnimale: false,
      trasporto: 'vettore',
      attivo: true,
    });
    expect(elenco.find((f) => f.id === latteria)).toMatchObject({
      ragioneSociale: 'Latteria Rossi',
      categorie: ['Latticini'],
    });

    // Con «aggiorna»: solo le colonne del file; telefono e referente restano, niente doppioni.
    await chiama('PATCH', `${t}/fornitori/${latteria}`, amministratore, { attivo: false });
    const sovra = (await importa(csv, { conferma: true, sovrascrivi: true })).json<Esito>();
    expect(sovra).toMatchObject({ applicato: true, create: 0, aggiornate: 2, saltate: 0 });
    elenco = await fornitori();
    expect(elenco).toHaveLength(2);
    expect(elenco.find((f) => f.id === latteria)).toMatchObject({
      ragioneSociale: 'Latteria Rossi S.r.l.',
      partitaIva: '12345678903',
      categorie: ['Latticini', 'Formaggi'],
      contatti: { referente: 'Anna', telefono: '051 123456', email: 'info@rossi.example' },
      origineAnimale: true,
      numeroVerificatoIl: '2026-11-03',
      trasporto: 'proprio',
      attivo: false,
    });

    // Il file esportato si ricarica così com'è: tutto già presente, nessun errore.
    const esportato = await chiama('GET', `${t}/fornitori.csv`, amministratore);
    expect(esportato.headers['content-type']).toContain('text/csv');
    expect(esportato.body).toContain('Ragione sociale;Partita IVA;Categorie;Referente;');
    expect(esportato.body).toContain('03/11/2026');
    const giro = (
      await importa(esportato.body, { conferma: true, sovrascrivi: true })
    ).json<Esito>();
    expect(giro).toMatchObject({ applicato: true, create: 0, aggiornate: 2, errori: [] });
    expect((await fornitori()).find((f) => f.id === latteria)).toMatchObject({
      categorie: ['Latticini', 'Formaggi'],
      contatti: { referente: 'Anna', telefono: '051 123456', email: 'info@rossi.example' },
      origineAnimale: true,
      numeroVerificatoIl: '2026-11-03',
      attivo: false,
    });

    // L'altra azienda non è stata toccata.
    expect((await fornitori(altra)).map((f) => f.ragioneSociale)).toEqual(['Ortofrutta Verdi']);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'fornitore'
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

  it('importa solo chi può creare un fornitore a mano', async () => {
    const { t, s1, membro } = await azienda();
    const csv = 'Ragione sociale\nFornitore X\n';
    for (const ruolo of ['dipendente', 'responsabile_haccp'] as const) {
      const utente = await membro(ruolo, [s1]);
      const r = await chiama('POST', `${t}/fornitori/importa`, utente, { csv, conferma: true });
      expect(r.statusCode).toBe(403);
    }
    const altra = await azienda();
    const r = await chiama('POST', `${t}/fornitori/importa`, altra.amministratore, {
      csv,
      conferma: true,
    });
    expect(r.statusCode).toBeGreaterThanOrEqual(403);
    expect((await chiama('GET', `${t}/fornitori.csv`, altra.amministratore)).statusCode).toBe(
      r.statusCode,
    );
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from fornitore where ragione_sociale = 'Fornitore X'`;
    expect(conta?.n).toBe(0);
  });
});
