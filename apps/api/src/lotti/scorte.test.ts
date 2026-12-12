/** F-241: durata delle materie prime e scorta minima per sede (giacenza, permessi, ambito, audit). */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Scorta {
  materiaPrimaId: string;
  materia: string;
  minimo: number;
  unita: string;
  giacenza: number;
  lottiConteggiati: number;
  lottiNonConfrontabili: number;
  sottoScorta: boolean;
  attiva: boolean;
}

describe('durata e scorta minima delle materie prime', () => {
  it('durata senza default, modificabile e nell’audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const senza = await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Sale' });
    expect(senza.json()).toMatchObject({ durataGiorni: null });
    // ESEMPIO – valore dimostrativo: la durata la decide l'azienda.
    const r = await chiama('POST', `${t}/materie-prime`, amministratore, {
      nome: 'Farina',
      unita: 'kg',
      durataGiorni: 180,
    });
    expect(r.statusCode).toBe(201);
    const id = r.json<{ id: string }>().id;
    expect(r.json()).toMatchObject({ durataGiorni: 180 });
    expect(
      (await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'X', durataGiorni: 0 }))
        .statusCode,
    ).toBe(400);
    const p = await chiama('PATCH', `${t}/materie-prime/${id}`, amministratore, {
      durataGiorni: null,
    });
    expect(p.json()).toMatchObject({ durataGiorni: null, nome: 'Farina' });
    const [voce] = await admin<{ prima: { durataGiorni: number }; dopo: { durataGiorni: null } }[]>`
      select prima, dopo from audit_log where tenant_id = ${tenantId}
        and entita_tipo = 'materia_prima' and azione = 'modifica'`;
    expect(voce?.prima.durataGiorni).toBe(180);
    expect(voce?.dopo.durataGiorni).toBeNull();
  });

  it('sotto scorta: stessa unità, esauriti esclusi, altra sede esclusa; permessi, ambito, audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const materia = async (nome: string, unita: string) =>
      (await chiama('POST', `${t}/materie-prime`, amministratore, { nome, unita })).json<{
        id: string;
      }>().id;
    const farina = await materia('Farina', 'kg');
    const uova = await materia('Uova', 'pz');
    const zucchero = await materia('Zucchero', 'kg');
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const fornitoreId = (
      await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Molino' })
    ).json<{ id: string }>().id;
    const ricevi = async (sedeId: string, righe: object[]) => {
      // ESEMPIO – da definire dal consulente HACCP: checklist usata solo per la prova.
      const puntoId = (
        await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
          nome: `Ricevimento ${randomUUID().slice(0, 4)}`,
          modelloId,
          limiti: { imballo_integro: { atteso: true } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
      const reg = randomUUID();
      const ok = await chiama('POST', `${t}/sedi/${sedeId}/registrazioni`, amministratore, {
        id: reg,
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori: {
          fornitore: { id: fornitoreId, nome: '' },
          prodotto: 'Merce',
          imballo_integro: true,
          etichetta_presente: true,
          ddt_presente: true,
        },
      });
      expect(ok.statusCode).toBe(201);
      const r = await chiama(
        'POST',
        `${t}/sedi/${sedeId}/registrazioni/${reg}/lotti`,
        amministratore,
        { righe },
      );
      expect(r.statusCode).toBe(201);
      return r.json<{ lotti: { id: string; codice: string }[] }>().lotti;
    };
    // ESEMPIO – valori dimostrativi: quantità e minimi li decide l'azienda.
    const lotti = await ricevi(s1, [
      { materiaPrimaId: farina, codice: 'F1', quantita: 4 },
      { materiaPrimaId: farina, codice: 'F2', quantita: 3 },
      { materiaPrimaId: farina, codice: 'F3', quantita: 2, unita: 'sacchi' },
      { materiaPrimaId: farina, codice: 'F4' },
      { materiaPrimaId: uova, codice: 'U1', quantita: 30 },
    ]);
    await ricevi(s2, [{ materiaPrimaId: farina, codice: 'S2', quantita: 100 }]);

    const dipendente = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const consulente = await membro('consulente', [s1]);
    const base = `${t}/sedi/${s1}/scorte-minime`;
    // Nessun minimo precaricato.
    expect((await chiama('GET', base, dipendente)).json<{ scorte: Scorta[] }>().scorte).toEqual([]);

    // Impostare il minimo: anagrafica in scrittura sulla sede.
    expect(
      (await chiama('PUT', `${base}/${farina}`, dipendente, { minimo: 10, unita: 'kg' }))
        .statusCode,
    ).toBe(403);
    expect(
      (await chiama('PUT', `${base}/${farina}`, responsabile, { minimo: 10, unita: 'kg' }))
        .statusCode,
    ).toBe(403);
    expect(
      (await chiama('PUT', `${base}/${farina}`, amministratore, { minimo: 0, unita: 'kg' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await chiama('PUT', `${base}/${randomUUID()}`, amministratore, { minimo: 1, unita: 'kg' }))
        .statusCode,
    ).toBe(404);
    const f = await chiama('PUT', `${base}/${farina}`, amministratore, { minimo: 10, unita: 'KG' });
    expect(f.statusCode).toBe(200);
    expect(f.json()).toMatchObject({
      materia: 'Farina',
      giacenza: 7,
      lottiConteggiati: 2,
      lottiNonConfrontabili: 2,
      sottoScorta: true,
    });
    expect(
      (await chiama('PUT', `${base}/${uova}`, consulente, { minimo: 12, unita: 'pz' })).statusCode,
    ).toBe(200);
    // Minimo senza lotti: giacenza zero.
    await chiama('PUT', `${base}/${zucchero}`, amministratore, { minimo: 5, unita: 'kg' });
    // Altra sede: minimo proprio, i suoi lotti non contano nella sede 1.
    const s2Scorta = await chiama(
      'PUT',
      `${t}/sedi/${s2}/scorte-minime/${farina}`,
      amministratore,
      {
        minimo: 50,
        unita: 'kg',
      },
    );
    expect(s2Scorta.json()).toMatchObject({ giacenza: 100, sottoScorta: false });

    const elenco = async (q = '') =>
      (await chiama('GET', `${base}${q}`, dipendente)).json<{ scorte: Scorta[] }>().scorte;
    expect((await elenco()).map((s) => [s.materia, s.giacenza, s.sottoScorta])).toEqual([
      ['Farina', 7, true],
      ['Uova', 30, false],
      ['Zucchero', 0, true],
    ]);
    // Lotto esaurito: esce dalla giacenza.
    const f2 = lotti.find((l) => l.codice === 'F2')?.id ?? '';
    await chiama('POST', `${t}/sedi/${s1}/lotti/${f2}/esaurito`, amministratore, {
      esaurito: true,
    });
    // Materia disattivata: fuori dall'elenco "sotto scorta".
    await chiama('PATCH', `${t}/materie-prime/${zucchero}`, amministratore, { attiva: false });
    expect(
      (await elenco('?sottoScorta=true')).map((s) => [s.materia, s.giacenza, s.minimo, s.unita]),
    ).toEqual([['Farina', 4, 10, 'KG']]);

    // Ambito: la sede 2 è fuori per il dipendente.
    expect((await chiama('GET', `${t}/sedi/${s2}/scorte-minime`, dipendente)).statusCode).toBe(404);
    expect(
      (
        await chiama('PUT', `${t}/sedi/${s2}/scorte-minime/${uova}`, consulente, {
          minimo: 1,
          unita: 'pz',
        })
      ).statusCode,
    ).toBe(404);

    // Aggiornamento e rimozione del minimo.
    await chiama('PUT', `${base}/${farina}`, amministratore, { minimo: 3, unita: 'kg' });
    expect((await chiama('DELETE', `${base}/${uova}`, dipendente)).statusCode).toBe(403);
    expect((await chiama('DELETE', `${base}/${uova}`, amministratore)).statusCode).toBe(204);
    expect((await chiama('DELETE', `${base}/${uova}`, amministratore)).statusCode).toBe(404);
    expect((await elenco()).map((s) => [s.materia, s.sottoScorta])).toEqual([
      ['Farina', false],
      ['Zucchero', true],
    ]);

    const voci = await admin<{ azione: string; sede_id: string; prima: unknown; dopo: unknown }[]>`
      select azione, sede_id, prima, dopo from audit_log where tenant_id = ${tenantId}
        and entita_tipo = 'scorta_minima_materia' order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual([
      'crea',
      'crea',
      'crea',
      'crea',
      'modifica',
      'elimina',
    ]);
    expect(voci[4]).toMatchObject({
      sede_id: s1,
      prima: { minimo: 10, unita: 'KG' },
      dopo: { minimo: 3, unita: 'kg' },
    });

    // Altra azienda: non vede né modifica.
    const altra = await azienda();
    expect(
      (
        await chiama('GET', `${altra.t}/sedi/${altra.s1}/scorte-minime`, altra.amministratore)
      ).json<{
        scorte: Scorta[];
      }>().scorte,
    ).toEqual([]);
    expect(
      (
        await chiama(
          'PUT',
          `${altra.t}/sedi/${altra.s1}/scorte-minime/${farina}`,
          altra.amministratore,
          { minimo: 1, unita: 'kg' },
        )
      ).statusCode,
    ).toBe(404);
    // Sede dell'altra azienda nel proprio percorso: la RLS non restituisce nulla.
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/scorte-minime`, altra.amministratore)).json<{
        scorte: Scorta[];
      }>().scorte,
    ).toEqual([]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/scorte-minime`, altra.amministratore)).statusCode,
    ).toBe(404);
  });
});
