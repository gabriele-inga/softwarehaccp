/**
 * Etichette interne delle preparazioni (F-103): durata per ricetta (vuota di default), proposta
 * con scadenza calcolata e allergeni, stampa registrata con audit anche dal Dipendente,
 * permessi di sede, isolamento.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

/** Preparazione inserita direttamente (le rotte delle preparazioni sono provate in F-142). */
async function preparazione(
  tenantId: string,
  sedeId: string,
  creatoDa: string,
  ricettaId: string | null,
  nome = 'Ragù',
) {
  const id = randomUUID();
  await admin`
    insert into preparazione (id, tenant_id, sede_id, ricetta_id, nome, lotto_interno, preparata_il, creato_da)
    values (${id}, ${tenantId}, ${sedeId}, ${ricettaId}, ${nome}, ${`20261211-${id.slice(0, 4)}`},
            '2026-12-11T10:00:00+01:00', ${creatoDa})`;
  return id;
}

describe('etichette interne (F-103)', () => {
  it('durata per ricetta, proposta, stampa registrata e registro', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const sedano = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Sedano' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/materie-prime/${sedano}/scheda`, amministratore, {
      allergeni: ['sedano'],
      tracce: [],
    });
    const ricetta = (
      await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Ragù', tipo: 'semilavorato' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/ricette/${ricetta}/composizione`, amministratore, {
      righe: [{ materiaPrimaId: sedano, quantita: 100, unita: 'g' }],
    });

    // Nessun valore predefinito.
    const urlDurata = `${t}/ricette/${ricetta}/durata-interna`;
    expect((await chiama('GET', urlDurata, amministratore)).json()).toEqual({
      ricettaId: ricetta,
      giorni: null,
      conservazione: null,
    });
    const prep = await preparazione(tenantId, s1, amministratore.id, ricetta);
    const urlProposta = `${t}/sedi/${s1}/preparazioni/${prep}/etichetta-interna`;
    expect((await chiama('GET', urlProposta, amministratore)).json()).toMatchObject({
      nome: 'Ragù',
      scadenza: null,
      conservazione: null,
      giorni: null,
      contiene: ['sedano'],
      completo: true,
    });

    // ESEMPIO – valore dimostrativo: durata e conservazione le stabilisce l'operatore.
    const salvata = await chiama('PUT', urlDurata, amministratore, {
      giorni: 3,
      conservazione: ' Da 0 a 4 °C ',
    });
    expect(salvata.statusCode, salvata.body).toBe(200);
    expect(salvata.json()).toMatchObject({ giorni: 3, conservazione: 'Da 0 a 4 °C' });
    expect((await chiama('GET', urlProposta, amministratore)).json()).toMatchObject({
      scadenza: '2026-12-14',
      conservazione: 'Da 0 a 4 °C',
      giorni: 3,
    });

    // Il Dipendente stampa (registri in scrittura) ma non configura la durata.
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await chiama('PUT', urlDurata, dipendente, { giorni: 1, conservazione: null })).statusCode,
    ).toBe(403);
    const urlStampa = `${t}/sedi/${s1}/preparazioni/${prep}/etichette-interne`;
    const stampa = await chiama('POST', urlStampa, dipendente, { copie: 4 });
    expect(stampa.statusCode, stampa.body).toBe(201);
    expect(stampa.json()).toMatchObject({
      copie: 4,
      scadenza: '2026-12-14',
      conservazione: 'Da 0 a 4 °C',
      contiene: ['sedano'],
      lottoInterno: expect.stringMatching(/^20261211-/) as unknown,
    });
    expect(stampa.json()).not.toHaveProperty('giorni');
    // Data lasciata da compilare a mano.
    const aMano = await chiama('POST', urlStampa, amministratore, {
      copie: 1,
      scadenza: null,
      conservazione: '',
    });
    expect(aMano.json()).toMatchObject({ scadenza: null, conservazione: null });

    const registro = await chiama('GET', `${t}/sedi/${s1}/etichette-interne`, dipendente);
    expect(registro.statusCode, registro.body).toBe(200);
    expect(
      registro.json<{ etichette: { copie: number; scadenza: string | null }[] }>().etichette,
    ).toMatchObject([
      { copie: 1, scadenza: null },
      { copie: 4, scadenza: '2026-12-14' },
    ]);

    const voci = await admin<{ entita_tipo: string; azione: string }[]>`
      select entita_tipo, azione from audit_log
       where tenant_id = ${tenantId}
         and entita_tipo in ('durata_interna', 'etichetta_interna') order by id`;
    expect(voci).toEqual([
      { entita_tipo: 'durata_interna', azione: 'crea' },
      { entita_tipo: 'etichetta_interna', azione: 'crea' },
      { entita_tipo: 'etichetta_interna', azione: 'crea' },
    ]);
  });

  it('preparazione senza ricetta: allergeni incompleti', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const prep = await preparazione(tenantId, s1, amministratore.id, null, 'Brodo');
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s1}/preparazioni/${prep}/etichetta-interna`,
          amministratore,
        )
      ).json(),
    ).toMatchObject({ contiene: [], completo: false, scadenza: null });
  });

  it('permessi di sede e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const prepA2 = await preparazione(a.tenantId, a.s2, a.amministratore.id, null);
    const prepB = await preparazione(b.tenantId, b.s1, b.amministratore.id, null);

    // Preparazione di un'altra sede o di un'altra azienda: 404.
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/sedi/${a.s1}/preparazioni/${prepA2}/etichette-interne`,
          a.amministratore,
          { copie: 1 },
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama(
          'GET',
          `${a.t}/sedi/${a.s1}/preparazioni/${prepB}/etichetta-interna`,
          a.amministratore,
        )
      ).statusCode,
    ).toBe(404);
    // Il Dipendente della sola sede 1 non stampa nella sede 2.
    const dipendente = await a.membro('dipendente', [a.s1]);
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/sedi/${a.s2}/preparazioni/${prepA2}/etichette-interne`,
          dipendente,
          { copie: 1 },
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${a.t}/sedi/${a.s2}/etichette-interne`, dipendente)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/sedi/${a.s2}/preparazioni/${prepA2}/etichette-interne`,
          a.amministratore,
          { copie: 101 },
        )
      ).statusCode,
    ).toBe(400);
  });
});
