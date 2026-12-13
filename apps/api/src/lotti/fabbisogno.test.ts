/**
 * F-243: fabbisogno dalla ricetta e dalla resa, proposta FEFO dei lotti della sede (materie
 * prime e semilavorati), esclusione di scaduti e bloccati, mancanza, dosi scritte a mano,
 * permessi e isolamento per sede.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Fabbisogno {
  dosi: number | null;
  dosiCalcolate: boolean;
  resaIndicata: boolean;
  righe: {
    nome: string;
    quantita: number | null;
    unita: string;
    mancante: number;
    esclusi: { scaduti: number; respinti: number; unitaDiverse: number };
    prelievi: { tipo: string; codice: string; quantita: number; unita: string | null }[];
  }[];
}

const giorno = (giorni: number) =>
  new Date(Date.now() + giorni * 86_400_000).toLocaleDateString('sv-SE', {
    timeZone: 'Europe/Rome',
  });

describe('fabbisogno e proposta FEFO', () => {
  it('quantità dalla resa, lotti in ordine di scadenza, mancanza, semilavorati', async () => {
    const { tenantId, t, s1, s2, amministratore, membro } = await azienda();
    const farina = randomUUID();
    const uova = randomUUID();
    await admin`insert into materia_prima (id, tenant_id, nome, unita) values
      (${farina}, ${tenantId}, 'Farina', 'kg'), (${uova}, ${tenantId}, 'Uova', 'pz')`;
    const lotto = async (
      sedeId: string,
      materia: string,
      codice: string,
      q: number,
      u: string,
      scade: string,
    ) => {
      const id = randomUUID();
      await admin`insert into lotto (id, tenant_id, sede_id, materia_prima_id, codice, quantita, unita, scadenza, ricevuto_il, creato_da)
        values (${id}, ${tenantId}, ${sedeId}, ${materia}, ${codice}, ${q}, ${u}, ${scade}, now(), ${amministratore.id})`;
      return id;
    };
    await lotto(s1, farina, 'FAR-TARDI', 10, 'kg', giorno(30));
    await lotto(s1, farina, 'FAR-PRESTO', 0.5, 'kg', giorno(2));
    await lotto(s1, farina, 'FAR-SCADUTA', 10, 'kg', giorno(-1));
    const bloccato = await lotto(s1, farina, 'FAR-BLOCCATA', 10, 'kg', giorno(1));
    await admin`insert into lotto_blocco (tenant_id, sede_id, lotto_id, motivo, bloccato_da)
      values (${tenantId}, ${s1}, ${bloccato}, 'Richiamo', ${amministratore.id})`;
    await lotto(s2, farina, 'FAR-ALTRA-SEDE', 10, 'kg', giorno(1));
    await lotto(s1, uova, 'UOVA-1', 4, 'pz', giorno(5));

    const pasta = randomUUID();
    const ripieno = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo, resa_percentuale) values
      (${pasta}, ${tenantId}, 'Pasta ripiena', 'prodotto', 80),
      (${ripieno}, ${tenantId}, 'Ripieno', 'semilavorato', null)`;
    // ESEMPIO – valore dimostrativo: 600 g farina + 6 uova + 400 g ripieno.
    await admin`insert into ricetta_ingrediente (tenant_id, ricetta_id, posizione, materia_prima_id, sotto_ricetta_id, quantita, unita) values
      (${tenantId}, ${pasta}, 1, ${farina}, null, 600, 'g'),
      (${tenantId}, ${pasta}, 2, ${uova}, null, 6, 'pz'),
      (${tenantId}, ${pasta}, 3, null, ${ripieno}, 400, 'g')`;
    const semilavorato = await chiama('POST', `${t}/sedi/${s1}/lotti-produzione`, amministratore, {
      ricettaId: ripieno,
      prodottoIl: giorno(0),
      quantita: 2,
      unita: 'kg',
      codice: 'RIP-1',
      scadenza: giorno(3),
      stato: 'aperto',
      consumi: [],
    });
    expect(semilavorato.statusCode).toBe(201);

    const url = (q: string) =>
      `${t}/sedi/${s1}/lotti-produzione/fabbisogno?ricettaId=${pasta}&${q}`;
    const dipendente = await membro('dipendente', [s1]);
    // Pezzi e peso nella composizione: le dosi non si calcolano dal peso prodotto.
    const senza = await chiama('GET', url('quantita=2&unita=kg'), dipendente);
    expect(senza.statusCode).toBe(200);
    const s = senza.json<Fabbisogno>();
    expect(s.dosi).toBeNull();
    expect(s.dosiCalcolate).toBe(false);
    expect(s.resaIndicata).toBe(true);
    expect(s.righe.map((r) => r.quantita)).toEqual([null, null, null]);

    // Due dosi scritte a mano.
    const f = (await chiama('GET', url('dosi=2'), dipendente)).json<Fabbisogno>();
    expect(f.dosi).toBe(2);
    const [rFarina, rUova, rRipieno] = f.righe;
    expect(rFarina?.quantita).toBe(1200);
    expect(rFarina?.unita).toBe('g');
    // FEFO: prima il lotto che scade prima (0,5 kg), poi l'altro; scaduto, bloccato e altra sede no.
    expect(rFarina?.prelievi.map((p) => [p.codice, p.quantita, p.unita])).toEqual([
      ['FAR-PRESTO', 0.5, 'kg'],
      ['FAR-TARDI', 0.7, 'kg'],
    ]);
    expect(rFarina?.esclusi.scaduti).toBe(1);
    expect(rFarina?.mancante).toBe(0);
    // Uova: 12 richieste, 4 in giacenza ⇒ mancano 8.
    expect(rUova?.prelievi.map((p) => [p.codice, p.quantita])).toEqual([['UOVA-1', 4]]);
    expect(rUova?.mancante).toBe(8);
    // Semilavorato con il suo lotto di produzione, in kg.
    expect(rRipieno?.prelievi).toEqual([
      expect.objectContaining({ tipo: 'produzione', codice: 'RIP-1', quantita: 0.8, unita: 'kg' }),
    ]);

    // Composizione tutta a peso: dosi dal peso prodotto e dalla resa.
    await admin`delete from ricetta_ingrediente where ricetta_id = ${pasta} and posizione = 2`;
    const calcolato = (
      await chiama('GET', url('quantita=1.6&unita=kg'), dipendente)
    ).json<Fabbisogno>();
    // 1000 g di ingredienti × 80% = 800 g a dose ⇒ 1,6 kg = 2 dosi.
    expect(calcolato.dosi).toBe(2);
    expect(calcolato.dosiCalcolate).toBe(true);
    expect(calcolato.righe.map((r) => r.quantita)).toEqual([1200, 800]);

    // Permessi e isolamento: sede fuori ambito ⇒ 404; prodotto sconosciuto ⇒ 404.
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s2}/lotti-produzione/fabbisogno?ricettaId=${pasta}&dosi=1`,
          dipendente,
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s1}/lotti-produzione/fabbisogno?ricettaId=${randomUUID()}&dosi=1`,
          dipendente,
        )
      ).statusCode,
    ).toBe(404);
    const altra = await azienda();
    expect(
      (
        await chiama(
          'GET',
          `${altra.t}/sedi/${altra.s1}/lotti-produzione/fabbisogno?ricettaId=${pasta}&dosi=1`,
          altra.amministratore,
        )
      ).statusCode,
    ).toBe(404);
  });
});
