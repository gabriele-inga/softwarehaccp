/**
 * Tracciabilità e richiamo (F-206): albero a valle su più livelli (semilavorato → prodotto) fino
 * ai clienti, albero a monte con fornitori, ricerca, CSV di simulazione con audit, blocco dei
 * lotti coinvolti (con approvazione) e lotto ricevuto bloccato non utilizzabile.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface AlberoTracciabilita {
  origine: { codice: string; stato: string };
  direzione: string;
  monte: { tipo: string; codice: string; livello: number; fornitore: string | null }[];
  valle: { codice: string; livello: number; padreId: string }[];
  preparazioni: { lottoInterno: string }[];
  spedizioni: { cliente: string; codiceLotto: string; email: string | null }[];
  riepilogo: {
    lotti: { tipo: string; id: string; codice: string; bloccabile: boolean }[];
    clienti: { cliente: string; spedizioni: number; quantita: { quantita: number }[] }[];
    fornitori: string[];
    quantitaSpedita: { quantita: number; unita: string }[];
  };
}

/** Pomodoro (lotto ricevuto) → base (semilavorato) → sugo → spedito a un cliente. */
async function preparaFiliera() {
  const a = await azienda();
  const { t, tenantId, s1, s2, amministratore } = a;
  const materia = randomUUID();
  await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Pomodoro', 'kg')`;
  const fornitore = randomUUID();
  await admin`insert into fornitore (id, tenant_id, ragione_sociale) values (${fornitore}, ${tenantId}, 'Orto Srl')`;
  const lottoMp = async (sedeId: string, codice: string) => {
    const id = randomUUID();
    await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, fornitore_id, ricevuto_il, creato_da)
      values (${id}, ${tenantId}, ${sedeId}, ${materia}, ${codice}, 100, 'kg', ${fornitore}, now(), ${amministratore.id})`;
    return id;
  };
  const ricetta = async (nome: string, tipo: string) => {
    const id = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${id}, ${tenantId}, ${nome}, ${tipo})`;
    return id;
  };
  const pomodoro = await lottoMp(s1, 'POM-F1');
  const altro = await lottoMp(s1, 'POM-F2');
  const pomodoroS2 = await lottoMp(s2, 'POM-S2');
  const base = await ricetta('Base pomodoro', 'semilavorato');
  const sugo = await ricetta('Sugo pronto', 'prodotto');
  const produci = async (ricettaId: string, codice: string, consumi: object[]) => {
    const r = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
      ricettaId,
      prodottoIl: '2026-12-12',
      quantita: 20,
      unita: 'kg',
      codice: `${codice}-${randomUUID().slice(0, 6)}`,
      stato: 'rilasciato',
      consumi,
    });
    expect(r.statusCode).toBe(201);
    return r.json<{ id: string; codice: string }>();
  };
  const lottoBase = await produci(base, 'BASE', [{ lottoId: pomodoro, quantita: 30 }]);
  const lottoSugo = await produci(sugo, 'SUGO', [{ lottoProduzioneId: lottoBase.id, quantita: 5 }]);
  const estraneo = await produci(sugo, 'ALTRO', [{ lottoId: altro, quantita: 1 }]);
  const cliente = (
    await chiama('POST', `${t}/clienti-spedizioni`, amministratore, {
      ragioneSociale: 'Bar Centrale',
      email: 'ordini@bar.example',
    })
  ).json<{ id: string }>().id;
  const spedita = await chiama('POST', `${t}/sedi/${s1}/spedizioni`, amministratore, {
    clienteId: cliente,
    speditaIl: '2026-12-13',
    documento: 'DDT 7',
    righe: [{ lottoProduzioneId: lottoSugo.id, quantita: 4 }],
  });
  expect(spedita.statusCode).toBe(201);
  return { ...a, pomodoro, pomodoroS2, lottoBase, lottoSugo, estraneo, sugo };
}

describe('tracciabilità', () => {
  it('a valle da un lotto ricevuto fino al cliente, a monte da un lotto prodotto', async () => {
    const { t, s1, membro, pomodoro, pomodoroS2, lottoBase, lottoSugo, estraneo } =
      await preparaFiliera();
    const dipendente = await membro('dipendente', [s1]);

    const valle = await chiama(
      'GET',
      `${t}/sedi/${s1}/tracciabilita?lottoId=${pomodoro}`,
      dipendente,
    );
    expect(valle.statusCode).toBe(200);
    const v = valle.json<AlberoTracciabilita>();
    expect(v.direzione).toBe('valle');
    expect(v.valle.map((x) => [x.codice, x.livello])).toEqual([
      [lottoBase.codice, 1],
      [lottoSugo.codice, 2],
    ]);
    expect(v.valle.map((x) => x.codice)).not.toContain(estraneo.codice);
    expect(v.spedizioni).toMatchObject([
      { cliente: 'Bar Centrale', codiceLotto: lottoSugo.codice, email: 'ordini@bar.example' },
    ]);
    expect(v.riepilogo.clienti).toMatchObject([
      { cliente: 'Bar Centrale', spedizioni: 1, quantita: [{ quantita: 4 }] },
    ]);
    expect(v.riepilogo.fornitori).toEqual(['Orto Srl']);
    expect(v.riepilogo.quantitaSpedita).toEqual([{ quantita: 4, unita: 'kg' }]);
    expect(v.riepilogo.lotti.map((l) => l.codice)).toEqual([
      'POM-F1',
      lottoBase.codice,
      lottoSugo.codice,
    ]);

    const monte = (
      await chiama(
        'GET',
        `${t}/sedi/${s1}/tracciabilita?lottoProduzioneId=${lottoSugo.id}`,
        dipendente,
      )
    ).json<AlberoTracciabilita>();
    expect(monte.direzione).toBe('entrambe');
    expect(monte.monte.map((m) => [m.tipo, m.codice, m.livello, m.fornitore])).toEqual([
      ['produzione', lottoBase.codice, 1, null],
      ['materia', 'POM-F1', 2, 'Orto Srl'],
    ]);
    expect(monte.spedizioni).toHaveLength(1);

    // Ricerca per codice, materia e fornitore.
    const cerca = (q: string) =>
      chiama('GET', `${t}/sedi/${s1}/tracciabilita/cerca?q=${encodeURIComponent(q)}`, dipendente);
    const perFornitore = (await cerca('orto')).json<{ lottiMateria: { codice: string }[] }>();
    expect(perFornitore.lottiMateria.map((l) => l.codice).sort()).toEqual(['POM-F1', 'POM-F2']);
    const perProdotto = (await cerca('sugo pronto')).json<{ lottiProduzione: unknown[] }>();
    expect(perProdotto.lottiProduzione).toHaveLength(2);

    // Altra sede e origine mancante.
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/tracciabilita?lottoId=${pomodoroS2}`, dipendente))
        .statusCode,
    ).toBe(404);
    expect((await chiama('GET', `${t}/sedi/${s1}/tracciabilita`, dipendente)).statusCode).toBe(400);
  });

  it('CSV della simulazione di richiamo con audit; permessi', async () => {
    const { t, s1, s2, membro, pomodoro } = await preparaFiliera();
    const dipendente = await membro('dipendente', [s1]);
    const soloS2 = await membro('dipendente', [s2]);
    const csv = await chiama(
      'GET',
      `${t}/sedi/${s1}/tracciabilita.csv?lottoId=${pomodoro}&simulazione=true`,
      dipendente,
    );
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-disposition']).toContain('simulazione-richiamo-POM-F1.csv');
    expect(csv.body).toContain('SIMULAZIONE DI RICHIAMO');
    expect(csv.body).toContain('Bar Centrale');
    expect(csv.body).toContain('ordini@bar.example');
    const [voce] = await admin<{ dopo: { simulazione: boolean; clienti: number } }[]>`
      select dopo from audit_log where entita_id = ${pomodoro} and azione = 'export'`;
    expect(voce?.dopo).toMatchObject({ simulazione: true, clienti: 1 });
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/tracciabilita?lottoId=${pomodoro}`, soloS2)).statusCode,
    ).toBe(404);
  });

  it('blocco dei lotti coinvolti: approvazione, audit, lotti non più utilizzabili', async () => {
    const { t, s1, membro, amministratore, pomodoro, lottoBase, lottoSugo, sugo } =
      await preparaFiliera();
    const dipendente = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const t0 = (
      await chiama('GET', `${t}/sedi/${s1}/tracciabilita?lottoId=${pomodoro}`, responsabile)
    ).json<AlberoTracciabilita>();
    const lotti = t0.riepilogo.lotti.map((l) =>
      l.tipo === 'materia' ? { lottoId: l.id } : { lottoProduzioneId: l.id },
    );
    const blocca = (chi: typeof dipendente, corpo: object) =>
      chiama('POST', `${t}/sedi/${s1}/tracciabilita/blocco`, chi, corpo);
    expect((await blocca(dipendente, { lotti, motivo: 'Richiamo' })).statusCode).toBe(403);
    expect((await blocca(responsabile, { lotti, motivo: '' })).statusCode).toBe(400);
    const r = await blocca(responsabile, { lotti, motivo: 'Sospetta contaminazione' });
    expect(r.json()).toEqual({ modificati: 3 });
    // Ripetuto: nulla da bloccare.
    expect((await blocca(responsabile, { lotti, motivo: 'Ancora' })).json()).toEqual({
      modificati: 0,
    });

    const t1 = (
      await chiama('GET', `${t}/sedi/${s1}/tracciabilita?lottoId=${pomodoro}`, responsabile)
    ).json<AlberoTracciabilita>();
    expect(t1.origine.stato).toBe('bloccato');
    expect(t1.riepilogo.lotti.every((l) => !l.bloccabile)).toBe(true);
    const voci = await admin<{ entita_tipo: string; motivo: string }[]>`
      select entita_tipo, motivo from audit_log
       where azione = 'blocca' and entita_id in (${pomodoro}, ${lottoBase.id}, ${lottoSugo.id})`;
    expect(voci).toHaveLength(3);
    expect(voci.every((v) => v.motivo === 'Sospetta contaminazione')).toBe(true);

    // Il lotto ricevuto bloccato non si usa in produzione né in preparazione, né compare tra i
    // lotti disponibili; i lotti di produzione bloccati non si spediscono.
    const prod = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
      ricettaId: sugo,
      prodottoIl: '2026-12-14',
      quantita: 1,
      unita: 'kg',
      codice: `X-${randomUUID().slice(0, 6)}`,
      consumi: [{ lottoId: pomodoro, quantita: 1 }],
    });
    expect(codiceErrore(prod)).toBe('LOTTO_BLOCCATO');
    const prep = await chiama('POST', `${t}/sedi/${s1}/preparazioni`, amministratore, {
      nome: 'Salsa',
      preparataIl: '2026-12-14T08:00:00.000Z',
      ingredienti: [{ lottoId: pomodoro }],
    });
    expect(codiceErrore(prep)).toBe('LOTTO_BLOCCATO');
    const lottiMp = (
      await chiama('GET', `${t}/sedi/${s1}/lotti?giacenza=true`, amministratore)
    ).json<{ lotti: { id: string; bloccato: boolean; motivoBlocco: string | null }[] }>().lotti;
    expect(lottiMp.find((l) => l.id === pomodoro)).toMatchObject({
      bloccato: true,
      motivoBlocco: 'Sospetta contaminazione',
    });

    // Sblocco del lotto ricevuto: approvazione e audit.
    const sblocca = (chi: typeof dipendente) =>
      chiama('POST', `${t}/sedi/${s1}/lotti/${pomodoro}/blocco`, chi, { bloccato: false });
    expect((await sblocca(dipendente)).statusCode).toBe(403);
    expect((await sblocca(responsabile)).statusCode).toBe(204);
    const [ultima] = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${pomodoro} order by id desc limit 1`;
    expect(ultima?.azione).toBe('sblocca');
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/lotti/${pomodoro}/blocco`, responsabile, {
          bloccato: true,
        })
      ).statusCode,
    ).toBe(400);
  });
});
