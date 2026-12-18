/**
 * Import CSV dei clienti delle spedizioni (F-279): anteprima senza scritture, conferma tutto o
 * niente, esistenti saltati o aggiornati, mai cancellati; permessi, isolamento tra aziende, audit.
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
interface Cliente {
  id: string;
  ragioneSociale: string;
  partitaIva: string | null;
  citta: string | null;
  telefono: string | null;
  note: string | null;
  attivo: boolean;
}

describe('import CSV dei clienti delle spedizioni (F-279)', () => {
  it('anteprima, conferma, esistenti saltati o aggiornati, export reimportabile, audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const altra = await azienda();
    const bar = (
      await chiama('POST', `${t}/clienti-spedizioni`, amministratore, {
        ragioneSociale: 'Bar Centrale',
        partitaIva: '01234567890',
        citta: 'Torino',
        telefono: '011 000000',
      })
    ).json<Cliente>().id;
    // Stessa partita IVA in un'altra azienda: non deve contare come «già presente».
    await chiama('POST', `${altra.t}/clienti-spedizioni`, altra.amministratore, {
      ragioneSociale: 'Pizzeria Luna',
      partitaIva: '09876543210',
    });
    const importa = (csv: string, extra: object = {}) =>
      chiama('POST', `${t}/clienti-spedizioni/importa`, amministratore, { csv, ...extra });
    const clienti = async (a = { t, amministratore }) =>
      (await chiama('GET', `${a.t}/clienti-spedizioni?tutti=true`, a.amministratore)).json<{
        clienti: Cliente[];
      }>().clienti;
    const csv =
      'Ragione sociale;Partita IVA / codice fiscale;Città;Note\n' +
      'Pizzeria Luna;09876543210;Milano;consegna al mattino\n' +
      'Bar Centrale S.r.l.;01234567890;Moncalieri;\n';

    const anteprima = (await importa(csv)).json<Esito>();
    expect(anteprima).toMatchObject({ applicato: false, create: 0, errori: [] });
    expect(anteprima.righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Pizzeria Luna', 'nuova', []],
      [3, 'Bar Centrale S.r.l.', 'esistente', []],
    ]);
    // L'anteprima non scrive nulla.
    expect(await clienti()).toHaveLength(1);

    // Una riga errata blocca tutto, anche con la conferma.
    const errato = (
      await importa(`${csv}Senza email valida;;;\n`.replace('Note\n', 'Email\n'), {
        conferma: true,
      })
    ).json<Esito>();
    expect(errato.applicato).toBe(false);
    expect(errato.righe[0]?.errori).toEqual(['Email: Email non valida']);
    expect(await clienti()).toHaveLength(1);

    // Conferma: il nuovo si crea, l'esistente si salta e resta com'era.
    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 1, aggiornate: 0, saltate: 1 });
    let elenco = await clienti();
    expect(elenco.find((c) => c.ragioneSociale === 'Pizzeria Luna')).toMatchObject({
      citta: 'Milano',
      note: 'consegna al mattino',
      attivo: true,
    });
    expect(elenco.find((c) => c.id === bar)).toMatchObject({
      ragioneSociale: 'Bar Centrale',
      citta: 'Torino',
    });

    // Con «aggiorna»: cambiano solo le colonne del file (il telefono resta), niente doppioni.
    await chiama('PATCH', `${t}/clienti-spedizioni/${bar}`, amministratore, { attivo: false });
    const sovra = (await importa(csv, { conferma: true, sovrascrivi: true })).json<Esito>();
    expect(sovra).toMatchObject({ applicato: true, create: 0, aggiornate: 2, saltate: 0 });
    elenco = await clienti();
    expect(elenco).toHaveLength(2);
    expect(elenco.find((c) => c.id === bar)).toMatchObject({
      ragioneSociale: 'Bar Centrale S.r.l.',
      citta: 'Moncalieri',
      telefono: '011 000000',
      note: null,
      attivo: false,
    });

    // Il file esportato si ricarica così com'è: tutto già presente, nessun errore.
    const esportato = await chiama('GET', `${t}/clienti-spedizioni.csv`, amministratore);
    expect(esportato.body).toContain('Referente;Note;Spedizioni;Attivo');
    const giro = (await importa(esportato.body)).json<Esito>();
    expect(giro.errori).toEqual([]);
    expect(giro.righe.map((r) => [r.stato, r.errori])).toEqual([
      ['esistente', []],
      ['esistente', []],
    ]);

    // L'altra azienda non è stata toccata.
    expect((await clienti(altra)).map((c) => c.ragioneSociale)).toEqual(['Pizzeria Luna']);

    const voci = await admin<{ azione: string; dopo: { origine?: string } }[]>`
      select azione, dopo from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'cliente' and dopo->>'origine' = 'import CSV'
       order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica', 'modifica']);
  });

  it('importa solo chi può creare un cliente a mano; file non valido rifiutato', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const csv = 'Ragione sociale\nCliente X\n';
    for (const ruolo of ['dipendente', 'responsabile_haccp'] as const) {
      const utente = await membro(ruolo, [s1]);
      const r = await chiama('POST', `${t}/clienti-spedizioni/importa`, utente, {
        csv,
        conferma: true,
      });
      expect(r.statusCode).toBe(403);
    }
    const altra = await azienda();
    expect(
      (
        await chiama('POST', `${t}/clienti-spedizioni/importa`, altra.amministratore, {
          csv,
          conferma: true,
        })
      ).statusCode,
    ).toBeGreaterThanOrEqual(403);
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from cliente where ragione_sociale = 'Cliente X'`;
    expect(conta?.n).toBe(0);

    const senzaColonna = (
      await chiama('POST', `${t}/clienti-spedizioni/importa`, amministratore, {
        csv: 'Città\nRoma\n',
        conferma: true,
      })
    ).json<Esito>();
    expect(senzaColonna).toMatchObject({
      applicato: false,
      errori: ['Manca la colonna «Ragione sociale»'],
    });
    expect(
      (await chiama('POST', `${t}/clienti-spedizioni/importa`, amministratore, { conferma: true }))
        .statusCode,
    ).toBe(400);
  });
});
