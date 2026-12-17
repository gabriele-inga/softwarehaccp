/**
 * Lotti di produzione (F-204): formato del codice, progressivo sicuro con richieste in
 * parallelo, unicità per azienda, consumi con giacenza, stati, eliminazione, permessi e audit.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Lotto {
  id: string;
  codice: string;
  residuo: number;
  stato: string;
  statoEffettivo: string;
  scadenza: string | null;
  tipoScadenza: string | null;
  riusi: number;
  daCompletare: boolean;
  consumi: { codice: string; nome: string; quantita: number; fornitore: string | null }[];
}

/** Azienda con una materia prima, ricette (prodotto e semilavorato) e lotti ricevuti. */
async function preparaAzienda() {
  const a = await azienda();
  const { tenantId, s1, s2, amministratore } = a;
  const materia = randomUUID();
  await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Pomodoro', 'kg')`;
  const fornitore = randomUUID();
  await admin`insert into fornitore (id, tenant_id, ragione_sociale) values (${fornitore}, ${tenantId}, 'Orto Srl')`;
  const lotto = async (sedeId: string, codice: string, quantita: number | null) => {
    const id = randomUUID();
    await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, fornitore_id, ricevuto_il, creato_da)
      values (${id}, ${tenantId}, ${sedeId}, ${materia}, ${codice}, ${quantita}, 'kg', ${fornitore}, now(), ${amministratore.id})`;
    return id;
  };
  const ricetta = async (nome: string, tipo = 'prodotto') => {
    const id = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${id}, ${tenantId}, ${nome}, ${tipo})`;
    return id;
  };
  return {
    ...a,
    lotto1: await lotto(s1, 'POM-1', 10),
    lottoSenzaQuantita: await lotto(s1, 'POM-2', null),
    lottoS2: await lotto(s2, 'POM-S2', 10),
    sugo: await ricetta('Sugo'),
    base: await ricetta('Base pomodoro', 'semilavorato'),
    lotto,
  };
}

describe('lotti di produzione', () => {
  it('formato del codice: validazione, permessi, codice prodotto e generazione per giorno', async () => {
    const { t, s1, amministratore, membro, sugo } = await preparaAzienda();
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await chiama('GET', `${t}/codici-lotto`, dipendente)).json<{ formato: unknown }>().formato,
    ).toBeNull();
    const nuovo = (corpo: object, u = dipendente) =>
      chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, u, {
        ricettaId: sugo,
        prodottoIl: '2026-12-12',
        quantita: 5,
        unita: 'kg',
        ...corpo,
      });
    // Senza formato e senza codice: nessun codice inventato.
    expect(codiceErrore(await nuovo({}))).toBe('FORMATO_ASSENTE');

    const formato = { formato: '{PROD}{AA}{GGG}-{NN}', azzeramento: 'giorno', perProdotto: true };
    expect((await chiama('PUT', `${t}/codici-lotto/formato`, dipendente, formato)).statusCode).toBe(
      403,
    );
    const errato = await chiama('PUT', `${t}/codici-lotto/formato`, amministratore, {
      formato: '{AA}-{NN}',
      azzeramento: 'giorno',
    });
    expect(errato.statusCode).toBe(400);
    expect(
      (await chiama('PUT', `${t}/codici-lotto/formato`, amministratore, formato)).statusCode,
    ).toBe(200);
    expect(codiceErrore(await nuovo({}))).toBe('CODICE_PRODOTTO_ASSENTE');
    expect(
      (
        await chiama('PUT', `${t}/codici-lotto/prodotti/${sugo}`, amministratore, {
          codice: 'SUGO',
        })
      ).statusCode,
    ).toBe(204);

    const primo = await nuovo({});
    expect(primo.statusCode).toBe(201);
    expect(primo.json<Lotto>().codice).toBe('SUGO26346-01');
    expect((await nuovo({})).json<Lotto>().codice).toBe('SUGO26346-02');
    // Un codice inserito a mano uguale al prossimo generato: il generatore lo salta.
    expect((await nuovo({ codice: 'SUGO26346-03' })).statusCode).toBe(201);
    expect((await nuovo({})).json<Lotto>().codice).toBe('SUGO26346-04');
    // Codice manuale già usato nell'azienda: rifiutato.
    expect(codiceErrore(await nuovo({ codice: 'SUGO26346-01' }))).toBe('CODICE_LOTTO_OCCUPATO');
    // Altro giorno: il progressivo riparte.
    expect((await nuovo({ prodottoIl: '2026-12-13' })).json<Lotto>().codice).toBe('SUGO26347-01');

    const config = (await chiama('GET', `${t}/codici-lotto`, amministratore)).json<{
      formato: { formato: string };
      prodotti: { nome: string; codice: string | null }[];
    }>();
    expect(config.formato.formato).toBe('{PROD}{AA}{GGG}-{NN}');
    expect(config.prodotti.find((p) => p.nome === 'Sugo')?.codice).toBe('SUGO');

    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log
       where entita_tipo in ('formato_codice_lotto', 'codice_prodotto', 'lotto_produzione')
         and tenant_id = (select tenant_id from lotto_produzione where codice = 'SUGO26346-01'
                          and tenant_id in (select tenant_id from formato_codice_lotto))
       order by id`;
    expect(voci.map((v) => `${v.entita_tipo}:${v.azione}`)).toEqual(
      expect.arrayContaining([
        'formato_codice_lotto:crea',
        'codice_prodotto:modifica',
        'lotto_produzione:crea',
      ]),
    );
  });

  it('progressivo unico anche con molte richieste in parallelo', async () => {
    const { t, s1, s2, amministratore, sugo } = await preparaAzienda();
    await chiama('PUT', `${t}/codici-lotto/formato`, amministratore, {
      formato: 'L{AAAA}-{NNN}',
      azzeramento: 'anno',
    });
    const risposte = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        chiama('POST', `${t}/sedi/${i % 2 ? s1 : s2}/lotti-produzione`, amministratore, {
          ricettaId: sugo,
          prodottoIl: '2026-03-01',
          quantita: 1,
          unita: 'pz',
        }),
      ),
    );
    expect(risposte.map((r) => r.statusCode)).toEqual(Array(12).fill(201));
    const codici = risposte.map((r) => r.json<Lotto>().codice).sort();
    expect(codici).toEqual(
      Array.from({ length: 12 }, (_, i) => `L2026-${String(i + 1).padStart(3, '0')}`),
    );
  });

  it('consumi in parallelo non superano la giacenza del lotto ricevuto', async () => {
    const { t, s1, amministratore, sugo, lotto } = await preparaAzienda();
    const scarso = await lotto(s1, 'POM-SCARSO', 3);
    const risposte = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
          ricettaId: sugo,
          prodottoIl: '2026-12-12',
          quantita: 1,
          unita: 'kg',
          codice: `PAR-${String(i)}`,
          consumi: [{ lottoId: scarso, quantita: 1 }],
        }),
      ),
    );
    const esiti = risposte.map((r) => r.statusCode).sort();
    expect(esiti).toEqual([201, 201, 201, 422, 422, 422]);
    const [r] = await admin<{ n: string }[]>`
      select sum(quantita)::text as n from lotto_produzione_consumo where lotto_id = ${scarso}`;
    expect(Number(r?.n)).toBe(3);
  });

  it('consumi, residuo, stati, semilavorati, eliminazione con ripristino e permessi', async () => {
    const { t, s1, membro, sugo, base, lotto1, lottoSenzaQuantita, lottoS2 } =
      await preparaAzienda();
    const dipendente = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const crea = (corpo: object, u = dipendente) =>
      chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, u, {
        prodottoIl: '2026-12-12',
        unita: 'kg',
        ...corpo,
      });
    const utilizzabili = async () =>
      (await chiama('GET', `${t}/sedi/${s1}/lotti-produzione/utilizzabili`, dipendente)).json<{
        materiePrime: { id: string; residuo: number | null }[];
        produzioni: { id: string; residuo: number }[];
      }>();

    expect(
      codiceErrore(
        await crea({
          ricettaId: base,
          quantita: 4,
          codice: 'B-X',
          consumi: [{ lottoId: lottoS2, quantita: 1 }],
        }),
      ),
    ).toBe('LOTTO_NON_VALIDO');
    expect(
      codiceErrore(
        await crea({
          ricettaId: base,
          quantita: 4,
          codice: 'B-X',
          consumi: [{ lottoId: lotto1, quantita: 10.5 }],
        }),
      ),
    ).toBe('GIACENZA_INSUFFICIENTE');
    expect(
      codiceErrore(
        await crea({
          ricettaId: base,
          quantita: 4,
          codice: 'B-X',
          consumi: [
            { lottoId: lotto1, quantita: 1 },
            { lottoId: lotto1, quantita: 1 },
          ],
        }),
      ),
    ).toBe('CONSUMO_RIPETUTO');

    const semilavorato = await crea({
      ricettaId: base,
      quantita: 4,
      codice: 'B-1',
      linea: 'Linea 1',
      confezioni: 2,
      consumi: [
        { lottoId: lotto1, quantita: 6 },
        { lottoId: lottoSenzaQuantita, quantita: 2 },
      ],
    });
    expect(semilavorato.statusCode).toBe(201);
    const b1 = semilavorato.json<Lotto>();
    expect(b1.stato).toBe('aperto');
    expect(b1.consumi.map((c) => `${c.codice}:${String(c.quantita)}:${c.fornitore ?? ''}`)).toEqual(
      ['POM-1:6:Orto Srl', 'POM-2:2:Orto Srl'],
    );
    let u = await utilizzabili();
    expect(u.materiePrime.find((l) => l.id === lotto1)?.residuo).toBe(4);
    expect(u.materiePrime.find((l) => l.id === lottoSenzaQuantita)?.residuo).toBeNull();
    expect(u.produzioni.find((p) => p.id === b1.id)?.residuo).toBe(4);

    // Il blocco lo esclude dalle produzioni; solo chi approva cambia lo stato.
    const stato = (s: string, utente = responsabile) =>
      chiama('PUT', `${t}/sedi/${s1}/lotti-produzione/${b1.id}/stato`, utente, { stato: s });
    expect((await stato('bloccato', dipendente)).statusCode).toBe(403);
    expect((await stato('bloccato')).json<Lotto>().stato).toBe('bloccato');
    expect(
      codiceErrore(
        await crea({
          ricettaId: sugo,
          quantita: 3,
          codice: 'S-1',
          consumi: [{ lottoProduzioneId: b1.id, quantita: 1 }],
        }),
      ),
    ).toBe('LOTTO_NON_UTILIZZABILE');
    expect((await stato('rilasciato')).json<Lotto>().stato).toBe('rilasciato');

    // Durata dai dati di etichetta del prodotto (F-304): scadenza calcolata.
    await admin`insert into etichetta_prodotto (tenant_id, ricetta_id, giorni_durata, tipo_data)
      values ((select tenant_id from ricetta where id = ${sugo}), ${sugo}, 5, 'tmc')`;
    const s1Lotto = await crea({
      ricettaId: sugo,
      quantita: 3,
      codice: 'S-1',
      consumi: [{ lottoProduzioneId: b1.id, quantita: 4 }],
    });
    expect(s1Lotto.statusCode).toBe(201);
    expect(s1Lotto.json<Lotto>()).toMatchObject({ scadenza: '2026-12-17', tipoScadenza: 'tmc' });
    const dettaglioB1 = (
      await chiama('GET', `${t}/sedi/${s1}/lotti-produzione/${b1.id}`, dipendente)
    ).json<Lotto>();
    expect(dettaglioB1).toMatchObject({ residuo: 0, statoEffettivo: 'esaurito', riusi: 1 });
    u = await utilizzabili();
    expect(u.produzioni.find((p) => p.id === b1.id)).toBeUndefined();

    const elenco = (
      await chiama('GET', `${t}/sedi/${s1}/lotti-produzione?stato=esaurito`, dipendente)
    ).json<{ lotti: { codice: string }[] }>();
    expect(elenco.lotti.map((l) => l.codice)).toEqual(['B-1']);

    // Riusato: non si elimina. Eliminato S-1, B-1 torna con il residuo.
    const elimina = (id: string, utente = responsabile) =>
      chiama('DELETE', `${t}/sedi/${s1}/lotti-produzione/${id}`, utente);
    expect(codiceErrore(await elimina(b1.id))).toBe('LOTTO_RIUSATO');
    const s1Id = s1Lotto.json<Lotto>().id;
    expect((await elimina(s1Id, dipendente)).statusCode).toBe(403);
    expect((await elimina(s1Id)).statusCode).toBe(204);
    u = await utilizzabili();
    expect(u.produzioni.find((p) => p.id === b1.id)?.residuo).toBe(4);
    expect((await elimina(b1.id)).statusCode).toBe(204);
    u = await utilizzabili();
    expect(u.materiePrime.find((l) => l.id === lotto1)?.residuo).toBe(10);

    const csv = await chiama('GET', `${t}/sedi/${s1}/lotti-produzione.csv`, dipendente);
    expect(csv.statusCode).toBe(200);
    expect(csv.body).toContain('Lotto;Prodotto');

    const azioni = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'lotto_produzione' and entita_id = ${b1.id}
       order by id`;
    expect(azioni.map((a) => a.azione)).toEqual([
      'crea',
      'cambia_stato',
      'cambia_stato',
      'elimina',
    ]);
  });

  it('F-273: si registra senza lotti, resta da completare e i lotti si aggiungono dopo', async () => {
    const {
      t,
      s1,
      s2,
      membro,
      amministratore,
      sugo,
      base,
      lotto1,
      lottoSenzaQuantita,
      lottoS2,
      lotto,
    } = await preparaAzienda();
    const dipendente = await membro('dipendente', [s1]);
    const radice = `${t}/sedi/${s1}/lotti-produzione`;
    const crea = async (ricettaId: string, codice: string, consumi: object[] = []) => {
      const r = await chiama('POST', radice, dipendente, {
        ricettaId,
        codice,
        consumi,
        prodottoIl: '2026-12-12',
        quantita: 4,
        unita: 'kg',
      });
      expect(r.statusCode).toBe(201);
      return r.json<Lotto>();
    };
    const completa = (id: string, consumi: object[], u = dipendente, sede = s1) =>
      chiama('POST', `${t}/sedi/${sede}/lotti-produzione/${id}/consumi`, u, { consumi });
    const daCompletare = async () =>
      (await chiama('GET', `${radice}?stato=da_completare`, dipendente))
        .json<{ lotti: { codice: string }[] }>()
        .lotti.map((l) => l.codice);
    const utilizzabili = async (per: string) =>
      (await chiama('GET', `${radice}/utilizzabili?per=${per}`, dipendente)).json<{
        materiePrime: { codice: string; residuo: number | null }[];
        produzioni: { codice: string }[];
      }>();

    const b = await crea(base, 'B-1');
    expect(b.daCompletare).toBe(true);
    expect(await daCompletare()).toEqual(['B-1']);
    const csv = await chiama('GET', `${t}/sedi/${s1}/lotti-produzione.csv`, dipendente);
    expect(csv.body).toContain('da completare');

    // Segnato esaurito o scaduto dopo la produzione: quel giorno c'era, quindi si può indicare.
    const finito = await lotto(s1, 'POM-FINITO', 3);
    await admin`update lotto set esaurito_il = now(), scadenza = '2026-12-13' where id = ${finito}`;
    const gia = await lotto(s1, 'POM-PRIMA', 3);
    await admin`update lotto set esaurito_il = '2026-12-01T10:00:00Z' where id = ${gia}`;
    const prima = await utilizzabili(b.id);
    expect(prima.materiePrime.map((l) => l.codice).sort()).toEqual([
      'POM-1',
      'POM-2',
      'POM-FINITO',
    ]);

    // Stesse regole della registrazione, più quelle del completamento.
    const errore = async (consumi: object[]) => codiceErrore(await completa(b.id, consumi));
    expect((await completa(b.id, [])).statusCode).toBe(400);
    expect(await errore([{ lottoId: lottoS2, quantita: 1 }])).toBe('LOTTO_NON_VALIDO');
    expect(await errore([{ lottoId: gia, quantita: 1 }])).toBe('LOTTO_NON_VALIDO');
    expect(await errore([{ lottoId: lotto1, quantita: 11 }])).toBe('GIACENZA_INSUFFICIENTE');
    expect(await errore([{ lottoProduzioneId: b.id, quantita: 1 }])).toBe('LOTTO_CIRCOLARE');
    expect(await daCompletare()).toEqual(['B-1']);

    const r = await completa(b.id, [
      { lottoId: lotto1, quantita: 6 },
      { lottoId: finito, quantita: 1 },
    ]);
    expect(r.statusCode).toBe(201);
    expect(r.json<Lotto>().daCompletare).toBe(false);
    expect(r.json<Lotto>().consumi.map((c) => `${c.codice}:${String(c.quantita)}`)).toEqual([
      'POM-1:6',
      'POM-FINITO:1',
    ]);
    expect(await daCompletare()).toEqual([]);
    // Si può aggiungere altro, non due volte lo stesso lotto; la giacenza è scesa.
    expect(await errore([{ lottoId: lotto1, quantita: 1 }])).toBe('CONSUMO_GIA_INDICATO');
    expect((await completa(b.id, [{ lottoId: lottoSenzaQuantita, quantita: 2 }])).statusCode).toBe(
      201,
    );
    expect((await utilizzabili(b.id)).materiePrime).toEqual([]);
    const s = await crea(sugo, 'S-1');
    expect((await utilizzabili(s.id)).materiePrime).toContainEqual(
      expect.objectContaining({ codice: 'POM-1', residuo: 4 }),
    );

    // Un lotto fatto con questo non ne può essere un ingrediente, nemmeno a più livelli.
    const finale = await crea(sugo, 'S-2', [{ lottoProduzioneId: s.id, quantita: 1 }]);
    expect((await completa(s.id, [{ lottoProduzioneId: b.id, quantita: 1 }])).statusCode).toBe(201);
    expect(await errore([{ lottoProduzioneId: finale.id, quantita: 1 }])).toBe('LOTTO_CIRCOLARE');
    expect((await utilizzabili(b.id)).produzioni).toEqual([]);

    // Permessi, sedi e aziende.
    const auditor = await membro('auditor', '*');
    const consumo = [{ lottoId: lotto1, quantita: 1 }];
    expect((await completa(s.id, consumo, auditor)).statusCode).toBe(403);
    expect((await completa(s.id, consumo, amministratore, s2)).statusCode).toBe(404);
    const altra = await azienda();
    expect((await completa(s.id, consumo, altra.amministratore)).statusCode).toBe(404);

    const voci = await admin<{ dopo: { codice: string; consumi: unknown[] } }[]>`
      select dopo from audit_log where entita_id = ${b.id} and azione = 'aggiungi_consumi'
       order by id`;
    expect(voci.map((v) => v.dopo.consumi.length)).toEqual([2, 1]);
  });

  it('F-273: completamenti in parallelo non superano la giacenza né si consumano a vicenda', async () => {
    const { t, s1, amministratore, base, lotto1 } = await preparaAzienda();
    const radice = `${t}/sedi/${s1}/lotti-produzione`;
    const crea = async (codice: string) =>
      (
        await chiama('POST', radice, amministratore, {
          ricettaId: base,
          codice,
          prodottoIl: '2026-12-12',
          quantita: 4,
          unita: 'kg',
        })
      ).json<Lotto>().id;
    const [a = '', b = ''] = [await crea('A'), await crea('B')];
    const completa = (id: string, consumo: object) =>
      chiama('POST', `${radice}/${id}/consumi`, amministratore, { consumi: [consumo] });
    const esiti = async (richieste: ReturnType<typeof completa>[]) =>
      (await Promise.all(richieste)).map((r) => r.statusCode).sort();
    expect(
      await esiti([
        completa(a, { lottoId: lotto1, quantita: 6 }),
        completa(b, { lottoId: lotto1, quantita: 6 }),
      ]),
    ).toEqual([201, 422]);
    expect(
      await esiti([
        completa(a, { lottoProduzioneId: b, quantita: 1 }),
        completa(b, { lottoProduzioneId: a, quantita: 1 }),
      ]),
    ).toEqual([201, 422]);
  });

  it('il codice lotto è unico nell’azienda, anche tra sedi, ma ripetibile in altre aziende', async () => {
    const a = await preparaAzienda();
    const b = await preparaAzienda();
    const crea = (x: typeof a, sedeId: string) =>
      chiama('POST', `${x.t}/sedi/${sedeId}/lotti-produzione`, x.amministratore, {
        ricettaId: x.sugo,
        prodottoIl: '2026-12-12',
        quantita: 1,
        unita: 'kg',
        codice: 'UNICO-1',
      });
    expect((await crea(a, a.s1)).statusCode).toBe(201);
    expect(codiceErrore(await crea(a, a.s2))).toBe('CODICE_LOTTO_OCCUPATO');
    expect((await crea(b, b.s1)).statusCode).toBe(201);
  });
});
