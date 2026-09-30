/** Fornitori (F-038) su PostgreSQL reale: CRUD, ricerca, permessi, isolamento, audit, registri. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Fornitore {
  id: string;
  ragioneSociale: string;
  partitaIva: string | null;
  attivo: boolean;
}

describe('fornitori', () => {
  it('CRUD con P.IVA formale, ricerca, disattivazione, permessi, isolamento e audit', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const crea = (u: typeof amministratore, corpo: object) =>
      chiama('POST', `${t}/fornitori`, u, corpo);
    let res = await crea(amministratore, {
      ragioneSociale: 'Latteria Rossi',
      partitaIva: 'IT 12345678903',
      categorie: ['Latticini'],
      contatti: { referente: 'Paolo', telefono: '051 123456', email: 'ordini@latteria.test' },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      ragioneSociale: 'Latteria Rossi',
      partitaIva: '12345678903',
      categorie: ['Latticini'],
      contatti: { referente: 'Paolo', telefono: '051 123456', email: 'ordini@latteria.test' },
      note: null,
      attivo: true,
    });
    const latteria = res.json<Fornitore>().id;
    expect(
      (await crea(amministratore, { ragioneSociale: 'X', partitaIva: '12345678901' })).statusCode,
    ).toBe(400);
    await crea(amministratore, { ragioneSociale: 'Ortofrutta Bianchi' });

    const nomi = async (u: typeof amministratore, q = '') =>
      (await chiama('GET', `${t}/fornitori${q}`, u))
        .json<{ fornitori: Fornitore[] }>()
        .fornitori.map((f) => f.ragioneSociale);
    expect(await nomi(amministratore)).toEqual(['Latteria Rossi', 'Ortofrutta Bianchi']);
    expect(await nomi(amministratore, '?q=LATT')).toEqual(['Latteria Rossi']);

    res = await chiama('PATCH', `${t}/fornitori/${latteria}`, amministratore, {
      attivo: false,
      note: 'Sostituito',
    });
    expect(res.json()).toMatchObject({
      attivo: false,
      note: 'Sostituito',
      partitaIva: '12345678903',
    });
    expect(await nomi(amministratore)).toEqual(['Ortofrutta Bianchi']);
    expect(await nomi(amministratore, '?tutti=true')).toEqual([
      'Latteria Rossi',
      'Ortofrutta Bianchi',
    ]);

    // Permessi: la Consulente scrive, l'Auditor legge soltanto, il Dipendente non vede l'anagrafica.
    const consulente = await membro('consulente', [s1]);
    expect((await crea(consulente, { ragioneSociale: 'Macelleria Verdi' })).statusCode).toBe(201);
    const auditor = await membro('auditor', '*');
    expect(await nomi(auditor)).toContain('Macelleria Verdi');
    expect((await crea(auditor, { ragioneSociale: 'Y' })).statusCode).toBe(403);
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/fornitori`, dipendente)).statusCode).toBe(403);

    // Isolamento: un'altra azienda non vede né modifica.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/fornitori`, altra.amministratore)).json<{
        fornitori: unknown[];
      }>().fornitori,
    ).toEqual([]);
    expect(
      (await chiama('GET', `${altra.t}/fornitori/${latteria}`, altra.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PATCH', `${altra.t}/fornitori/${latteria}`, altra.amministratore, {
          attivo: true,
        })
      ).statusCode,
    ).toBe(404);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'fornitore' and entita_id = ${latteria}
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica']);
  });

  it('registri: il campo fornitore sceglie dall’anagrafica e salva il nome come fotografia', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const fornitore = async (ragioneSociale: string) =>
      (await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale })).json<Fornitore>()
        .id;
    const latteria = await fornitore('Latteria Rossi');
    const vecchio = await fornitore('Vecchio fornitore');
    await chiama('PATCH', `${t}/fornitori/${vecchio}`, amministratore, { attivo: false });
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const puntoId = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Ricevimento',
        modelloId,
        limiti: {},
        frequenza: { tipo: 'a_evento' },
      })
    ).json<{ id: string }>().id;

    // Il Dipendente riceve i fornitori attivi con la compilazione.
    const dipendente = await membro('dipendente', [s1]);
    const compilazione = await chiama(
      'GET',
      `${t}/sedi/${s1}/punti-controllo/${puntoId}/compilazione`,
      dipendente,
    );
    expect(compilazione.json<{ fornitori: unknown[] }>().fornitori).toEqual([
      { id: latteria, nome: 'Latteria Rossi' },
    ]);

    const registra = (fornitoreId: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori: {
          fornitore: { id: fornitoreId, nome: 'nome inviato dal client' },
          prodotto: 'Mozzarella',
          imballo_integro: true,
          etichetta_presente: true,
          ddt_presente: true,
        },
      });
    const res = await registra(latteria);
    expect(res.statusCode).toBe(201);
    const [riga] = await admin<{ valori: { fornitore: unknown } }[]>`
      select valori from registrazione where id = ${res.json<{ id: string }>().id}`;
    expect(riga?.valori.fornitore).toEqual({ id: latteria, nome: 'Latteria Rossi' });
    // Rinominare il fornitore non cambia le registrazioni già fatte.
    await chiama('PATCH', `${t}/fornitori/${latteria}`, amministratore, {
      ragioneSociale: 'Latteria Rossi srl',
    });
    const [dopo] = await admin<{ valori: { fornitore: { nome: string } } }[]>`
      select valori from registrazione where id = ${res.json<{ id: string }>().id}`;
    expect(dopo?.valori.fornitore.nome).toBe('Latteria Rossi');

    expect(codiceErrore(await registra(vecchio))).toBe('FORNITORE_NON_VALIDO');
    const altra = await azienda();
    const estraneo = (
      await chiama('POST', `${altra.t}/fornitori`, altra.amministratore, {
        ragioneSociale: 'Estraneo',
      })
    ).json<Fornitore>().id;
    expect(codiceErrore(await registra(estraneo))).toBe('FORNITORE_NON_VALIDO');
  });
});
