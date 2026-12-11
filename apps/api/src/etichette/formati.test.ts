/**
 * Formati di stampa delle etichette (F-145): misure dell'azienda controllate (griglia nella
 * pagina, rotolo), nome unico, disattivazione, permessi, audit, isolamento; stampa e ristampa
 * delle etichette interne con il formato e con la traccia nel registro e nell'audit.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

// ESEMPIO – valore dimostrativo: misure di un foglio A4 da 24 etichette.
const a4 = {
  nome: 'A4 24 etichette',
  tipo: 'foglio',
  paginaLarghezzaMm: 210,
  paginaAltezzaMm: 297,
  etichettaLarghezzaMm: 70,
  etichettaAltezzaMm: 37,
  colonne: 3,
  righe: 8,
  margineAltoMm: 0.5,
  margineSinistroMm: 0,
  spazioColonneMm: 0,
  spazioRigheMm: 0,
};
// ESEMPIO – valore dimostrativo: rotolo per stampante di etichette.
const rotolo = {
  ...a4,
  nome: 'Rotolo 62x29',
  tipo: 'rotolo',
  paginaLarghezzaMm: 62,
  paginaAltezzaMm: 29,
  etichettaLarghezzaMm: 62,
  etichettaAltezzaMm: 29,
  colonne: 1,
  righe: 1,
  margineAltoMm: 0,
};

describe('formati di stampa delle etichette (F-145)', () => {
  it('crea, controlla le misure, modifica, disattiva; lettura anche per chi stampa', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const url = `${t}/etichette/formati`;
    const creato = await chiama('POST', url, amministratore, a4);
    expect(creato.statusCode, creato.body).toBe(201);
    const id = creato.json<{ id: string }>().id;
    expect(creato.json()).toMatchObject({ ...a4, attivo: true });
    expect((await chiama('POST', url, amministratore, a4)).statusCode).toBe(409);
    // Griglia che non sta nella pagina: rifiutata dallo schema e dopo una modifica.
    expect(
      (await chiama('POST', url, amministratore, { ...a4, nome: 'X', colonne: 4 })).statusCode,
    ).toBe(400);
    const largo = await chiama('PATCH', `${url}/${id}`, amministratore, { colonne: 4 });
    expect(largo.statusCode).toBe(422);
    expect(codiceErrore(largo)).toBe('FORMATO_NON_VALIDO');
    expect((await chiama('POST', url, amministratore, { ...rotolo, righe: 2 })).statusCode).toBe(
      400,
    );
    const r = await chiama('POST', url, amministratore, rotolo);
    expect(r.statusCode, r.body).toBe(201);
    const idRotolo = r.json<{ id: string }>().id;

    // Il Dipendente legge i formati attivi ma non li modifica.
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('POST', url, dipendente, { ...a4, nome: 'Y' })).statusCode).toBe(403);
    expect((await chiama('PATCH', `${url}/${id}`, dipendente, { righe: 7 })).statusCode).toBe(403);
    const disattivato = await chiama('PATCH', `${url}/${idRotolo}`, amministratore, {
      attivo: false,
    });
    expect(disattivato.json()).toMatchObject({ attivo: false });
    const elenco = await chiama('GET', url, dipendente);
    expect(elenco.statusCode, elenco.body).toBe(200);
    expect(elenco.json<{ formati: { nome: string }[] }>().formati.map((f) => f.nome)).toEqual([
      'A4 24 etichette',
    ]);
    expect(
      (await chiama('GET', `${url}?tutti=true`, amministratore)).json<{ formati: unknown[] }>()
        .formati,
    ).toHaveLength(2);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'formato_stampa_etichetta' order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'crea', 'modifica']);
  });

  it('stampa con il formato, ristampa nel registro e nell’audit', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const formato = (await chiama('POST', `${t}/etichette/formati`, amministratore, a4)).json<{
      id: string;
    }>().id;
    const disattivo = (
      await chiama('POST', `${t}/etichette/formati`, amministratore, rotolo)
    ).json<{ id: string }>().id;
    await chiama('PATCH', `${t}/etichette/formati/${disattivo}`, amministratore, { attivo: false });
    const prep = randomUUID();
    await admin`
      insert into preparazione (id, tenant_id, sede_id, nome, lotto_interno, preparata_il, creato_da)
      values (${prep}, ${tenantId}, ${s1}, 'Brodo', '20261211-1', '2026-12-11T10:00:00+01:00',
              ${amministratore.id})`;
    const dipendente = await membro('dipendente', [s1]);
    const urlStampa = `${t}/sedi/${s1}/preparazioni/${prep}/etichette-interne`;
    expect(
      (await chiama('POST', urlStampa, dipendente, { copie: 1, formatoId: disattivo })).statusCode,
    ).toBe(422);
    const stampa = await chiama('POST', urlStampa, dipendente, {
      copie: 2,
      scadenza: '2026-12-13',
      formatoId: formato,
    });
    expect(stampa.statusCode, stampa.body).toBe(201);
    expect(stampa.json()).toMatchObject({
      copie: 2,
      formato: { id: formato, colonne: 3 },
      ristampaDi: null,
    });
    const originale = stampa.json<{ id: string }>().id;

    // Ristampa: stessi dati, formato della stampa originale se non se ne sceglie un altro.
    const urlRistampa = `${t}/sedi/${s1}/etichette-interne/${originale}/ristampa`;
    const ristampa = await chiama('POST', urlRistampa, dipendente, { copie: 3 });
    expect(ristampa.statusCode, ristampa.body).toBe(201);
    expect(ristampa.json()).toMatchObject({
      copie: 3,
      scadenza: '2026-12-13',
      formato: { id: formato },
      ristampaDi: originale,
    });
    // Ristampa di una ristampa: punta sempre alla stampa originale; null = A4 a due colonne.
    const seconda = await chiama(
      'POST',
      `${t}/sedi/${s1}/etichette-interne/${ristampa.json<{ id: string }>().id}/ristampa`,
      dipendente,
      { copie: 1, formatoId: null },
    );
    expect(seconda.json()).toMatchObject({ formato: null, ristampaDi: originale });
    expect(
      (await chiama('POST', urlRistampa, dipendente, { copie: 1, formatoId: disattivo }))
        .statusCode,
    ).toBe(422);

    const registro = (await chiama('GET', `${t}/sedi/${s1}/etichette-interne`, dipendente)).json<{
      etichette: { copie: number; ristampaDi: string | null; formatoId: string | null }[];
    }>().etichette;
    expect(registro.map((e) => [e.copie, e.ristampaDi, e.formatoId])).toEqual([
      [1, originale, null],
      [3, originale, formato],
      [2, null, formato],
    ]);
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'etichetta_interna' order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'ristampa', 'ristampa']);
  });

  it('permessi di sede e isolamento della ristampa e dei formati', async () => {
    const a = await azienda();
    const b = await azienda();
    const prep = randomUUID();
    await admin`
      insert into preparazione (id, tenant_id, sede_id, nome, lotto_interno, preparata_il, creato_da)
      values (${prep}, ${a.tenantId}, ${a.s1}, 'Brodo', '20261211-2', '2026-12-11T10:00:00+01:00',
              ${a.amministratore.id})`;
    const stampa = (
      await chiama(
        'POST',
        `${a.t}/sedi/${a.s1}/preparazioni/${prep}/etichette-interne`,
        a.amministratore,
        { copie: 1 },
      )
    ).json<{ id: string }>().id;
    // Dipendente di un'altra sede: la sede fuori ambito non esiste per lui (404).
    const altraSede = await a.membro('dipendente', [a.s2]);
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/sedi/${a.s1}/etichette-interne/${stampa}/ristampa`,
          altraSede,
          {
            copie: 1,
          },
        )
      ).statusCode,
    ).toBe(404);
    // Stampa di un'altra sede chiesta dalla propria: non trovata.
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/sedi/${a.s2}/etichette-interne/${stampa}/ristampa`,
          a.amministratore,
          { copie: 1 },
        )
      ).statusCode,
    ).toBe(404);
    // Altra azienda: né la stampa né il formato.
    const formatoB = (await chiama('POST', `${b.t}/etichette/formati`, b.amministratore, a4)).json<{
      id: string;
    }>().id;
    expect(
      (
        await chiama(
          'POST',
          `${b.t}/sedi/${b.s1}/etichette-interne/${stampa}/ristampa`,
          b.amministratore,
          { copie: 1 },
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama(
          'POST',
          `${a.t}/sedi/${a.s1}/etichette-interne/${stampa}/ristampa`,
          a.amministratore,
          { copie: 1, formatoId: formatoB },
        )
      ).statusCode,
    ).toBe(422);
    expect(
      (
        await chiama('PATCH', `${a.t}/etichette/formati/${formatoB}`, a.amministratore, {
          righe: 7,
        })
      ).statusCode,
    ).toBe(404);
    expect((await chiama('GET', `${b.t}/etichette/formati`, a.amministratore)).statusCode).toBe(
      404,
    );
  });
});
