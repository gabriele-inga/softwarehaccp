/**
 * F-245: cruscotto di produzione della sede (indicatori, lotti al giorno, scadenze entro N
 * giorni); permessi per sede e isolamento tra tenant. Le date sono relative a oggi (Europe/Rome).
 */
import { randomUUID } from 'node:crypto';
import { aggiungiGiorni } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Cruscotto {
  oggi: string;
  dal: string;
  giorniScadenze: number;
  indicatori: Record<string, number>;
  lottiAlGiorno: { giorno: string; lotti: number }[];
  inScadenza: {
    tipo: string;
    codice: string;
    scadenza: string;
    residuo: number | null;
    scaduto: boolean;
  }[];
  sottoScorta: {
    materia: string;
    giacenza: number;
    minimo: number;
    unita: string;
    lottiNonConfrontabili: number;
  }[];
}

const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const fra = (giorni: number) => aggiungiGiorni(oggi, giorni);

describe('cruscotto di produzione', () => {
  it('indicatori, lotti al giorno e scadenze della sede; permessi e isolamento', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const materia = randomUUID();
    await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${materia}, ${tenantId}, 'Farina', 'kg')`;
    const lottoMp = async (sedeId: string, codice: string, scadenza: string | null) => {
      const id = randomUUID();
      await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, scadenza, ricevuto_il, creato_da)
        values (${id}, ${tenantId}, ${sedeId}, ${materia}, ${codice}, 50, 'kg', ${scadenza}, now(), ${amministratore.id})`;
      return id;
    };
    const farina = await lottoMp(s1, 'FAR-1', fra(3));
    await lottoMp(s1, 'FAR-2', fra(60));
    await lottoMp(s1, 'FAR-SCADUTA', fra(-2));
    const bloccata = await lottoMp(s1, 'FAR-BLOCCATA', fra(1));
    await admin`insert into lotto_blocco (tenant_id, sede_id, lotto_id, motivo, bloccato_da)
      values (${tenantId}, ${s1}, ${bloccata}, 'Prova', ${amministratore.id})`;
    await lottoMp(s2, 'FAR-S2', fra(1));

    const pane = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${pane}, ${tenantId}, 'Pane', 'prodotto')`;
    await admin`insert into ricetta (tenant_id, nome, tipo) values (${tenantId}, 'Lievito madre', 'semilavorato')`;
    await admin`insert into ricetta (tenant_id, nome, tipo, attiva) values (${tenantId}, 'Focaccia', 'prodotto', false)`;
    const produci = async (prodottoIl: string, scadenza: string) => {
      const r = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
        ricettaId: pane,
        prodottoIl,
        quantita: 10,
        unita: 'kg',
        scadenza,
        codice: `PANE-${randomUUID().slice(0, 6)}`,
        stato: 'rilasciato',
        consumi: [{ lottoId: farina, quantita: 5 }],
      });
      expect(r.statusCode).toBe(201);
      return r.json<{ id: string; codice: string }>();
    };
    const recente = await produci(oggi, fra(2));
    await produci(fra(-1), fra(20));
    await produci(fra(-40), fra(90)); // fuori dalla finestra di 30 giorni

    const cliente = (
      await chiama('POST', `${t}/clienti-spedizioni`, amministratore, { ragioneSociale: 'Forno' })
    ).json<{ id: string }>().id;
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/spedizioni`, amministratore, {
          clienteId: cliente,
          speditaIl: oggi,
          righe: [{ lottoProduzioneId: recente.id, quantita: 2 }],
        })
      ).statusCode,
    ).toBe(201);
    for (const [tipo, chiuso] of [
      ['richiamo', false],
      ['simulazione', false],
      ['ritiro', true],
    ] as const) {
      await admin`insert into richiamo (tenant_id, sede_id, lotto_produzione_id, tipo, origine_codice, motivo, albero, aperto_da, chiuso_il, chiuso_da)
        values (${tenantId}, ${s1}, ${recente.id}, ${tipo}, 'X', 'Prova', '{}'::jsonb, ${amministratore.id}, ${chiuso ? new Date() : null}, ${chiuso ? amministratore.id : null})`;
    }

    const leggi = async (q = '', chi = amministratore, sede = s1) =>
      chiama('GET', `${t}/sedi/${sede}/cruscotto-produzione${q}`, chi);
    const r = await leggi();
    expect(r.statusCode).toBe(200);
    const c = r.json<Cruscotto>();
    expect(c.oggi).toBe(oggi);
    expect(c.giorniScadenze).toBe(7);
    expect(c.indicatori).toEqual({
      prodottiAttivi: 1,
      lottiProdotti: 2,
      spedizioni: 1,
      // FAR-1 (50 − 15), FAR-2, FAR-SCADUTA; la bloccata no.
      lottiMateriaDisponibili: 3,
      richiamiAperti: 1,
      lottiBloccati: 1,
    });
    expect(c.lottiAlGiorno).toHaveLength(30);
    expect(c.lottiAlGiorno.at(-1)).toEqual({ giorno: oggi, lotti: 1 });
    expect(c.lottiAlGiorno.at(-2)).toEqual({ giorno: fra(-1), lotti: 1 });
    expect(c.lottiAlGiorno.reduce((s, g) => s + g.lotti, 0)).toBe(2);
    expect(c.inScadenza.map((l) => [l.tipo, l.codice, l.residuo, l.scaduto])).toEqual([
      ['materia', 'FAR-SCADUTA', 50, true],
      ['prodotto', recente.codice, 8, false],
      ['materia', 'FAR-1', 35, false],
    ]);

    // Finestra più ampia: compare anche il secondo lotto di pane.
    const largo = (await leggi('?giorni=30')).json<Cruscotto>();
    expect(largo.inScadenza).toHaveLength(4);
    expect((await leggi('?giorni=400')).statusCode).toBe(400);

    // Dipendente della sola sede 1: legge la sua sede, non l'altra.
    const dipendente = await membro('dipendente', [s1]);
    expect((await leggi('', dipendente)).statusCode).toBe(200);
    expect([403, 404]).toContain((await leggi('', dipendente, s2)).statusCode);

    // Altro tenant: nessun dato di questa azienda.
    const altra = await azienda();
    const vuoto = (
      await chiama('GET', `${altra.t}/sedi/${altra.s1}/cruscotto-produzione`, altra.amministratore)
    ).json<Cruscotto>();
    expect(vuoto.indicatori).toEqual({
      prodottiAttivi: 0,
      lottiProdotti: 0,
      spedizioni: 0,
      lottiMateriaDisponibili: 0,
      richiamiAperti: 0,
      lottiBloccati: 0,
    });
    expect(vuoto.inScadenza).toEqual([]);
  });

  it('sotto scorta (F-250): solo le materie attive della sede sotto il minimo', async () => {
    const { t, tenantId, s1, s2, amministratore } = await azienda();
    const materia = async (nome: string, unita: string, attiva = true) => {
      const id = randomUUID();
      await admin`insert into materia_prima (id, tenant_id, nome, unita, attiva)
        values (${id}, ${tenantId}, ${nome}, ${unita}, ${attiva})`;
      return id;
    };
    const lotto = async (sedeId: string, materiaId: string, quantita: number, unita: string) => {
      await admin`insert into lotto (tenant_id, sede_id, materia_prima_id, codice, quantita, unita, ricevuto_il, creato_da)
        values (${tenantId}, ${sedeId}, ${materiaId}, ${randomUUID().slice(0, 8)}, ${quantita}, ${unita}, now(), ${amministratore.id})`;
    };
    // ESEMPIO – valore dimostrativo: minimi e quantità solo per la prova.
    const minimo = async (sedeId: string, materiaId: string, m: number, unita: string) => {
      const r = await chiama(
        'PUT',
        `${t}/sedi/${sedeId}/scorte-minime/${materiaId}`,
        amministratore,
        { minimo: m, unita },
      );
      expect(r.statusCode, r.body).toBe(200);
    };
    const farina = await materia('Farina', 'kg');
    const uova = await materia('Uova', 'pz');
    const sale = await materia('Sale', 'kg');
    // Sede 1: farina sotto (5 kg su 10, più un lotto in grammi non sommato), uova sopra.
    await lotto(s1, farina, 5, 'kg');
    await lotto(s1, farina, 500, 'g');
    await minimo(s1, farina, 10, 'kg');
    await lotto(s1, uova, 12, 'pz');
    await minimo(s1, uova, 6, 'pz');
    // Il sale sotto scorta ma disattivato non compare.
    await minimo(s1, sale, 1, 'kg');
    await admin`update materia_prima set attiva = false where id = ${sale}`;
    // Sede 2: farina sopra, uova senza lotti (sotto).
    await lotto(s2, farina, 50, 'kg');
    await minimo(s2, farina, 10, 'kg');
    await minimo(s2, uova, 30, 'pz');

    const cruscotto = async (sedeId: string) => {
      const r = await chiama('GET', `${t}/sedi/${sedeId}/cruscotto-produzione`, amministratore);
      expect(r.statusCode, r.body).toBe(200);
      return r.json<Cruscotto>().sottoScorta;
    };
    expect(await cruscotto(s1)).toEqual([
      expect.objectContaining({
        materia: 'Farina',
        giacenza: 5,
        minimo: 10,
        unita: 'kg',
        lottiNonConfrontabili: 1,
      }),
    ]);
    expect(await cruscotto(s2)).toEqual([
      expect.objectContaining({ materia: 'Uova', giacenza: 0, minimo: 30, unita: 'pz' }),
    ]);
  });
});
