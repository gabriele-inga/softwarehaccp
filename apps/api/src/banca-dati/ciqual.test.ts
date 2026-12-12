/** Banca dati degli ingredienti (F-313): file Ciqual, ricerca, permessi. */
import { CODICI_NUTRIENTI } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';
import { cercaCiqual, leggiTsvCiqual, valoreCiqual } from './ciqual.js';

describe('file Ciqual 2025', () => {
  it('valori: vuoto non noto, tracce, minore di', () => {
    expect(valoreCiqual('')).toBeNull();
    expect(valoreCiqual('t')).toEqual({ valore: 0, nota: 'tracce' });
    expect(valoreCiqual('<0.13')).toEqual({ valore: 0.13, nota: 'minore' });
    expect(valoreCiqual('10.3')).toEqual({ valore: 10.3, nota: null });
    expect(() => valoreCiqual('abc')).toThrow();
  });

  it('intestazione inattesa: errore', () => {
    expect(() => leggiTsvCiqual('a\tb\tc\n')).toThrow();
    const una = leggiTsvCiqual(
      `codice\tnome_fr\tnome_en\t${CODICI_NUTRIENTI.join('\t')}\n1\tPain\tBread\t1000\n`,
    );
    expect(una[0]).toEqual({
      codice: '1',
      nomeFr: 'Pain',
      nomeEn: 'Bread',
      valori: { energia_kj: { valore: 1000, nota: null } },
    });
  });

  it('ricerca senza accenti in francese o inglese; valori come pubblicati', () => {
    const r = cercaCiqual('farine ble T110');
    const farina = r.alimenti.find((a) => a.codice === '9410');
    expect(farina?.nomeEn).toBe('Wheat flour, type 110');
    expect(farina?.valori.proteine).toEqual({ valore: 10.3, nota: null });
    expect(farina?.valori.sale).toEqual({ valore: 0.13, nota: 'minore' });
    expect(cercaCiqual('wheat flour').alimenti.length).toBeGreaterThan(1);
    expect(cercaCiqual('zzzzqqq').alimenti).toEqual([]);
    // Al più 30 risultati, con l'indicazione che ce ne sono altri.
    const molti = cercaCiqual('fromage');
    expect(molti.alimenti).toHaveLength(30);
    expect(molti.altri).toBe(true);
  });
});

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

describe('rotta della banca dati (F-313)', () => {
  it('ricerca, testo troppo corto 400, altra azienda', async () => {
    const a = await azienda();
    const r = await chiama('GET', `${a.t}/banca-dati/alimenti?q=beurre`, a.amministratore);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json<{ alimenti: { nomeFr: string }[] }>().alimenti[0]?.nomeFr).toMatch(/Beurre/i);
    expect(
      (await chiama('GET', `${a.t}/banca-dati/alimenti?q=b`, a.amministratore)).statusCode,
    ).toBe(400);
    // Chi non è dell'azienda non la vede (404); per gli altri vale il permesso delle schede.
    const b = await azienda();
    expect(
      (await chiama('GET', `${a.t}/banca-dati/alimenti?q=beurre`, b.amministratore)).statusCode,
    ).toBe(404);
    const dipendente = await a.membro('dipendente', [a.s1]);
    const d = await chiama('GET', `${a.t}/banca-dati/alimenti?q=beurre`, dipendente);
    const schede = await chiama('GET', `${a.t}/materie-prime/schede`, dipendente);
    expect(d.statusCode).toBe(schede.statusCode);
  });
});
