/**
 * Clienti e spedizioni (F-205): anagrafica con permessi, spedizione che scala il residuo dei
 * lotti, lotti non spedibili (bloccati, esauriti, di altre sedi), residuo con richieste in
 * parallelo, eliminazione con approvazione, lotto spedito non eliminabile, CSV e audit.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Spedizione {
  id: string;
  cliente: string;
  documento: string | null;
  righe: { lottoProduzioneId: string; codice: string; prodotto: string; quantita: number }[];
}
interface Lotto {
  id: string;
  residuo: number;
  statoEffettivo: string;
  numeroSpedizioni: number;
  spedizioni: { cliente: string; quantita: number; documento: string | null }[];
}

async function preparaAzienda() {
  const a = await azienda();
  const { t, tenantId, s1, s2, amministratore } = a;
  const ricetta = randomUUID();
  await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${ricetta}, ${tenantId}, 'Sugo', 'prodotto')`;
  const lotto = async (sedeId: string, codice: string, quantita = 10, stato = 'rilasciato') => {
    const r = await chiama('POST', `${t}/sedi/${sedeId}/lotti-produzione`, amministratore, {
      ricettaId: ricetta,
      prodottoIl: '2026-12-12',
      quantita,
      unita: 'kg',
      codice,
      stato,
    });
    expect(r.statusCode).toBe(201);
    return r.json<{ id: string }>().id;
  };
  const cliente = (
    await chiama('POST', `${t}/clienti-spedizioni`, amministratore, {
      ragioneSociale: 'Bar Centrale',
      citta: 'Torino',
      email: 'ordini@bar.example',
      telefono: '011 000000',
    })
  ).json<{ id: string }>().id;
  return {
    ...a,
    cliente,
    lotto1: await lotto(s1, `S1-${randomUUID().slice(0, 6)}`),
    lotto2: await lotto(s1, `S1B-${randomUUID().slice(0, 6)}`, 4),
    bloccato: await lotto(s1, `BLK-${randomUUID().slice(0, 6)}`, 5, 'bloccato'),
    lottoS2: await lotto(s2, `S2-${randomUUID().slice(0, 6)}`),
  };
}

describe('clienti delle spedizioni', () => {
  it('anagrafica: permessi, validazione, disattivazione, CSV e audit', async () => {
    const { t, s1, amministratore, membro, cliente } = await preparaAzienda();
    const dipendente = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', [s1]);
    // Chi spedisce (registri scrittura) legge i clienti ma non li crea.
    const elenco = await chiama('GET', `${t}/clienti-spedizioni`, dipendente);
    expect(elenco.statusCode).toBe(200);
    expect(elenco.json<{ clienti: { ragioneSociale: string }[] }>().clienti).toHaveLength(1);
    expect(
      (await chiama('POST', `${t}/clienti-spedizioni`, dipendente, { ragioneSociale: 'X' }))
        .statusCode,
    ).toBe(403);
    expect(
      (await chiama('POST', `${t}/clienti-spedizioni`, responsabile, { ragioneSociale: 'X' }))
        .statusCode,
    ).toBe(403);
    expect((await chiama('GET', `${t}/clienti-spedizioni.csv`, dipendente)).statusCode).toBe(403);
    expect(
      (
        await chiama('POST', `${t}/clienti-spedizioni`, amministratore, {
          ragioneSociale: 'Y',
          email: 'non-email',
        })
      ).statusCode,
    ).toBe(400);

    const disattivato = await chiama(
      'PATCH',
      `${t}/clienti-spedizioni/${cliente}`,
      amministratore,
      {
        attivo: false,
        note: 'Chiuso',
      },
    );
    expect(disattivato.json()).toMatchObject({ attivo: false, note: 'Chiuso', citta: 'Torino' });
    expect(
      (await chiama('GET', `${t}/clienti-spedizioni`, amministratore)).json<{
        clienti: unknown[];
      }>().clienti,
    ).toHaveLength(0);
    expect(
      (await chiama('GET', `${t}/clienti-spedizioni?tutti=true`, amministratore)).json<{
        clienti: unknown[];
      }>().clienti,
    ).toHaveLength(1);
    const csv = await chiama('GET', `${t}/clienti-spedizioni.csv`, amministratore);
    expect(csv.body).toContain('Bar Centrale');
    expect(csv.body).toContain('ordini@bar.example');

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'cliente' and entita_id = ${cliente}
        or (entita_tipo = 'cliente' and azione = 'export' and tenant_id = (select tenant_id from cliente where id = ${cliente}))
       order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'disattiva', 'export']);
  });
});

describe('spedizioni', () => {
  it('scala il residuo, rifiuta lotti non spedibili e quantità oltre il residuo', async () => {
    const { t, s1, membro, cliente, lotto1, lotto2, bloccato, lottoS2, amministratore } =
      await preparaAzienda();
    const dipendente = await membro('dipendente', [s1]);
    const spedisci = (righe: object[], corpo: object = {}) =>
      chiama('POST', `${t}/sedi/${s1}/spedizioni`, dipendente, {
        clienteId: cliente,
        speditaIl: '2026-12-13',
        documento: 'DDT 15',
        righe,
        ...corpo,
      });

    expect(codiceErrore(await spedisci([{ lottoProduzioneId: bloccato, quantita: 1 }]))).toBe(
      'LOTTO_NON_SPEDIBILE',
    );
    expect(codiceErrore(await spedisci([{ lottoProduzioneId: lottoS2, quantita: 1 }]))).toBe(
      'LOTTO_NON_SPEDIBILE',
    );
    expect(codiceErrore(await spedisci([{ lottoProduzioneId: lotto1, quantita: 11 }]))).toBe(
      'GIACENZA_INSUFFICIENTE',
    );
    expect(
      codiceErrore(
        await spedisci([
          { lottoProduzioneId: lotto1, quantita: 1 },
          { lottoProduzioneId: lotto1, quantita: 1 },
        ]),
      ),
    ).toBe('LOTTO_RIPETUTO');
    expect((await spedisci([])).statusCode).toBe(400);

    const ok = await spedisci([
      { lottoProduzioneId: lotto1, quantita: 3.5 },
      { lottoProduzioneId: lotto2, quantita: 4 },
    ]);
    expect(ok.statusCode).toBe(201);
    const s = ok.json<Spedizione>();
    expect(s).toMatchObject({ cliente: 'Bar Centrale', documento: 'DDT 15' });
    expect(s.righe).toHaveLength(2);

    const lotto = (id: string) =>
      chiama('GET', `${t}/sedi/${s1}/lotti-produzione/${id}`, dipendente).then((r) =>
        r.json<Lotto>(),
      );
    expect(await lotto(lotto1)).toMatchObject({
      residuo: 6.5,
      numeroSpedizioni: 1,
      spedizioni: [{ cliente: 'Bar Centrale', quantita: 3.5, documento: 'DDT 15' }],
    });
    // Lotto spedito per intero: esaurito, non più spedibile né eliminabile.
    expect((await lotto(lotto2)).statoEffettivo).toBe('esaurito');
    expect(codiceErrore(await spedisci([{ lottoProduzioneId: lotto2, quantita: 1 }]))).toBe(
      'LOTTO_NON_SPEDIBILE',
    );
    expect(
      codiceErrore(
        await chiama('DELETE', `${t}/sedi/${s1}/lotti-produzione/${lotto1}`, amministratore),
      ),
    ).toBe('LOTTO_SPEDITO');

    // Cliente disattivato: nessuna nuova spedizione.
    await chiama('PATCH', `${t}/clienti-spedizioni/${cliente}`, amministratore, { attivo: false });
    expect(codiceErrore(await spedisci([{ lottoProduzioneId: lotto1, quantita: 1 }]))).toBe(
      'CLIENTE_NON_VALIDO',
    );

    // Elenco e filtri.
    const elenco = (q = '') =>
      chiama('GET', `${t}/sedi/${s1}/spedizioni${q}`, dipendente).then(
        (r) => r.json<{ spedizioni: Spedizione[] }>().spedizioni,
      );
    expect(await elenco()).toHaveLength(1);
    expect(await elenco('?cerca=DDT%2015')).toHaveLength(1);
    expect(await elenco('?cerca=Sugo')).toHaveLength(1);
    expect(await elenco(`?lottoProduzioneId=${lotto1}`)).toHaveLength(1);
    expect(await elenco(`?lottoProduzioneId=${bloccato}`)).toHaveLength(0);
    expect(await elenco('?dal=2026-12-14')).toHaveLength(0);
    const csv = await chiama('GET', `${t}/sedi/${s1}/spedizioni.csv`, dipendente);
    expect(csv.body.split('\n').filter(Boolean)).toHaveLength(3);
    expect(csv.body).toContain('13/12/2026');
  });

  it('due spedizioni in parallelo non superano il residuo', async () => {
    const { t, s1, amministratore, cliente, lotto2 } = await preparaAzienda();
    const risposte = await Promise.all(
      [1, 2, 3].map(() =>
        chiama('POST', `${t}/sedi/${s1}/spedizioni`, amministratore, {
          clienteId: cliente,
          speditaIl: '2026-12-13',
          righe: [{ lottoProduzioneId: lotto2, quantita: 2 }],
        }),
      ),
    );
    expect(risposte.filter((r) => r.statusCode === 201)).toHaveLength(2);
    expect(
      risposte.filter((r) => r.statusCode === 422 && codiceErrore(r) === 'LOTTO_NON_SPEDIBILE'),
    ).toHaveLength(1);
  });

  it('eliminazione con approvazione: il residuo torna; audit e altra sede', async () => {
    const { t, s1, s2, membro, cliente, lotto1, amministratore } = await preparaAzienda();
    const dipendente = await membro('dipendente', [s1]);
    const soloS2 = await membro('responsabile_haccp', [s2]);
    const s = (
      await chiama('POST', `${t}/sedi/${s1}/spedizioni`, dipendente, {
        clienteId: cliente,
        speditaIl: '2026-12-13',
        righe: [{ lottoProduzioneId: lotto1, quantita: 2 }],
      })
    ).json<Spedizione>();
    expect(
      (await chiama('DELETE', `${t}/sedi/${s1}/spedizioni/${s.id}`, dipendente)).statusCode,
    ).toBe(403);
    // Fuori ambito: la sede s1 non esiste per chi lavora solo in s2.
    expect((await chiama('GET', `${t}/sedi/${s1}/spedizioni`, soloS2)).statusCode).toBe(404);
    expect(
      (await chiama('DELETE', `${t}/sedi/${s2}/spedizioni/${s.id}`, amministratore)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('DELETE', `${t}/sedi/${s1}/spedizioni/${s.id}`, amministratore)).statusCode,
    ).toBe(204);
    const l = (
      await chiama('GET', `${t}/sedi/${s1}/lotti-produzione/${lotto1}`, amministratore)
    ).json<Lotto>();
    expect(l).toMatchObject({ residuo: 10, numeroSpedizioni: 0, spedizioni: [] });

    const voci = await admin<{ azione: string; prima: { righe?: unknown[] } | null }[]>`
      select azione, prima from audit_log where entita_tipo = 'spedizione' and entita_id = ${s.id}
       order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'elimina']);
    expect(voci[1]?.prima?.righe).toHaveLength(1);
  });
});
