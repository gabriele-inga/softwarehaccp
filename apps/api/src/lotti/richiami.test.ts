/**
 * F-244: registro di simulazioni, ritiri e richiami. La simulazione non blocca nulla e misura il
 * tempo alla chiusura; il ritiro blocca i lotti coinvolti; il richiamo porta i lotti prodotti a
 * `richiamato` (anche se già bloccati). Permessi (approvazione), audit, sede fuori ambito, chiusura
 * una sola volta, albero salvato all'apertura.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dettaglio {
  id: string;
  tipo: string;
  origineCodice: string;
  lottiBloccati: number;
  apertoDa: string;
  chiusoIl: string | null;
  esito: string | null;
  durataSecondi: number | null;
  albero: { riepilogo: { lotti: { codice: string }[]; clienti: { cliente: string }[] } };
}

async function prepara() {
  const a = await azienda();
  const { t, tenantId, s1, s2, amministratore } = a;
  const materia = randomUUID();
  await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Latte', 'l')`;
  const lottoMp = async (sedeId: string, codice: string) => {
    const id = randomUUID();
    await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, ricevuto_il, creato_da)
      values (${id}, ${tenantId}, ${sedeId}, ${materia}, ${codice}, 100, 'l', now(), ${amministratore.id})`;
    return id;
  };
  const latte = await lottoMp(s1, 'LAT-1');
  const latteS2 = await lottoMp(s2, 'LAT-S2');
  const ricetta = randomUUID();
  await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${ricetta}, ${tenantId}, 'Budino', 'prodotto')`;
  const budino = (
    await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
      ricettaId: ricetta,
      prodottoIl: '2026-12-12',
      quantita: 10,
      unita: 'kg',
      codice: `BUD-${randomUUID().slice(0, 6)}`,
      stato: 'rilasciato',
      consumi: [{ lottoId: latte, quantita: 5 }],
    })
  ).json<{ id: string; codice: string }>();
  const cliente = (
    await chiama('POST', `${t}/clienti-spedizioni`, amministratore, { ragioneSociale: 'Bar Sole' })
  ).json<{ id: string }>().id;
  await chiama('POST', `${t}/sedi/${s1}/spedizioni`, amministratore, {
    clienteId: cliente,
    speditaIl: '2026-12-13',
    documento: 'DDT 1',
    righe: [{ lottoProduzioneId: budino.id, quantita: 2 }],
  });
  return { ...a, latte, latteS2, budino };
}

describe('registro dei richiami', () => {
  it('simulazione: nessun blocco, cronometro alla chiusura, una sola chiusura', async () => {
    const { t, s1, amministratore, membro, latte, budino } = await prepara();
    const dipendente = await membro('dipendente', [s1]);
    const dati = { tipo: 'simulazione', lottoId: latte, motivo: 'Prova annuale' };
    expect((await chiama('POST', `${t}/sedi/${s1}/richiami`, dipendente, dati)).statusCode).toBe(
      403,
    );
    const aperto = await chiama('POST', `${t}/sedi/${s1}/richiami`, amministratore, dati);
    expect(aperto.statusCode).toBe(201);
    const r = aperto.json<Dettaglio>();
    expect(r).toMatchObject({ tipo: 'simulazione', origineCodice: 'LAT-1', lottiBloccati: 0 });
    expect(r.albero.riepilogo.lotti.map((l) => l.codice)).toEqual(['LAT-1', budino.codice]);
    expect(r.albero.riepilogo.clienti.map((c) => c.cliente)).toEqual(['Bar Sole']);
    const [blocchi] = await admin<{ n: number }[]>`
      select count(*)::int as n from lotto_blocco where lotto_id = ${latte}`;
    expect(blocchi?.n).toBe(0);

    // Il dipendente vede il registro ma non chiude.
    const elenco = await chiama('GET', `${t}/sedi/${s1}/richiami`, dipendente);
    expect(elenco.json<{ richiami: { id: string }[] }>().richiami.map((x) => x.id)).toEqual([r.id]);
    const chiusura = `${t}/sedi/${s1}/richiami/${r.id}/chiusura`;
    expect(
      (await chiama('POST', chiusura, dipendente, { esito: 'Tutto rintracciato' })).statusCode,
    ).toBe(403);
    // Apertura 90 secondi fa: il cronometro misura fino alla chiusura.
    await admin`update richiamo set aperto_il = now() - interval '90 seconds' where id = ${r.id}`;
    const chiuso = await chiama('POST', chiusura, amministratore, {
      esito: 'Clienti rintracciati in 90 secondi',
    });
    expect(chiuso.statusCode).toBe(200);
    const c = chiuso.json<Dettaglio>();
    expect(c.esito).toBe('Clienti rintracciati in 90 secondi');
    expect(c.durataSecondi).toBeGreaterThanOrEqual(90);
    expect(c.durataSecondi).toBeLessThan(120);
    expect(
      codiceErrore(await chiama('POST', chiusura, amministratore, { esito: 'Di nuovo' })),
    ).toBe('RICHIAMO_CHIUSO');

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_tipo = 'richiamo' and entita_id = ${r.id} order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'chiude']);
  });

  it('ritiro blocca i lotti coinvolti, richiamo li porta a richiamato', async () => {
    const { t, s1, s2, amministratore, membro, latte, latteS2, budino } = await prepara();
    const ritiro = await chiama('POST', `${t}/sedi/${s1}/richiami`, amministratore, {
      tipo: 'ritiro',
      lottoId: latte,
      motivo: 'Esito di laboratorio non conforme',
    });
    expect(ritiro.statusCode).toBe(201);
    expect(ritiro.json<Dettaglio>().lottiBloccati).toBe(2);
    const [blocco] = await admin<{ motivo: string }[]>`
      select motivo from lotto_blocco where lotto_id = ${latte}`;
    expect(blocco?.motivo).toBe('Ritiro: Esito di laboratorio non conforme');
    const stato = async () =>
      (
        await admin<{ stato: string }[]>`select stato from lotto_produzione where id = ${budino.id}`
      )[0]?.stato;
    expect(await stato()).toBe('bloccato');

    // Richiamo dal lotto prodotto (già bloccato): passa a richiamato.
    const richiamo = await chiama('POST', `${t}/sedi/${s1}/richiami`, amministratore, {
      tipo: 'richiamo',
      lottoProduzioneId: budino.id,
      motivo: 'Allergene non dichiarato',
    });
    expect(richiamo.statusCode).toBe(201);
    expect(richiamo.json<Dettaglio>().lottiBloccati).toBe(1);
    expect(await stato()).toBe('richiamato');
    const audit = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log
       where entita_tipo in ('lotto', 'lotto_produzione') and azione = 'blocca'
         and entita_id in (${latte}, ${budino.id})`;
    expect(audit[0]?.n).toBe(3);

    // Origine non valida, sede fuori ambito, lotto di un'altra sede.
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/richiami`, amministratore, {
          tipo: 'ritiro',
          motivo: 'x',
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/richiami`, amministratore, {
          tipo: 'ritiro',
          lottoId: latteS2,
          motivo: 'x',
        })
      ).statusCode,
    ).toBe(404);
    const responsabile = await membro('responsabile_haccp', [s1]);
    const id = richiamo.json<Dettaglio>().id;
    expect((await chiama('GET', `${t}/sedi/${s1}/richiami/${id}`, responsabile)).statusCode).toBe(
      200,
    );
    expect((await chiama('GET', `${t}/sedi/${s2}/richiami/${id}`, responsabile)).statusCode).toBe(
      404,
    );
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${altra.s1}/richiami/${id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
  });
});
