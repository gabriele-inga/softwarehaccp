/** F-346: le regole 0–7 dell'indicatore, ai bordi (docs/12-crm.md §2.3). */
import { describe, expect, it } from 'vitest';
import { calcolaIndicatore, giorniTra, type DatiIndicatore } from './indicatore.js';

const OGGI = '2026-12-21';
const fa = (giorni: number, oggi = OGGI): string =>
  new Date(Date.parse(`${oggi}T12:00:00Z`) - giorni * 86_400_000).toISOString().slice(0, 10);

/** Azienda attiva da 100 giorni che lavora ogni giorno: regola 7. */
const prova = (d: Partial<DatiIndicatore> = {}) =>
  calcolaIndicatore({
    oggi: OGGI,
    stato: 'attivo',
    iscrittaIl: fa(100),
    ultimoAccesso: OGGI,
    operazioni7: 5,
    operazioni30: 20,
    passi: 4,
    ...d,
  });

describe('indicatore', () => {
  it('0: sospesa e disdetta non si valutano, qualunque sia il resto', () => {
    for (const stato of ['sospeso', 'disdetto'] as const) {
      expect(prova({ stato, ultimoAccesso: null })).toEqual({
        livello: null,
        regola: 0,
        numeri: {},
      });
    }
  });

  it('1: mai entrata, da 7 giorni dall’iscrizione', () => {
    const mai = { ultimoAccesso: null, operazioni7: 0, operazioni30: 0, passi: 0 };
    expect(prova({ ...mai, iscrittaIl: fa(7) })).toEqual({
      livello: 'a_rischio',
      regola: 1,
      numeri: { giorniIscrizione: 7 },
    });
    expect(prova({ ...mai, iscrittaIl: fa(6) })).toEqual({
      livello: 'da_seguire',
      regola: 6,
      numeri: { passi: 0 },
    });
  });

  it('2 e 4: 14 giorni a rischio, da 7 a 13 da seguire, 6 buono', () => {
    const g = (n: number) => {
      const r = prova({ ultimoAccesso: fa(n) });
      return [r.livello, r.regola, r.numeri.giorniAccesso];
    };
    expect(g(14)).toEqual(['a_rischio', 2, 14]);
    expect(g(13)).toEqual(['da_seguire', 4, 13]);
    expect(g(7)).toEqual(['da_seguire', 4, 7]);
    expect(g(6)).toEqual(['buono', 7, 6]);
  });

  it('3: nessuna operazione in 30 giorni, da 30 giorni dall’iscrizione; vince sulla 4', () => {
    const ferma = { operazioni7: 0, operazioni30: 0 };
    expect(prova({ ...ferma, iscrittaIl: fa(30) }).regola).toBe(3);
    expect(prova({ ...ferma, iscrittaIl: fa(29) }).regola).toBe(5);
    expect(prova({ ...ferma, ultimoAccesso: fa(9) }).regola).toBe(3);
    expect(prova({ ...ferma, ultimoAccesso: fa(20) }).regola).toBe(2);
  });

  it('5: nessuna operazione in 7 giorni, da 7 giorni dall’iscrizione', () => {
    expect(prova({ operazioni7: 0 })).toEqual({ livello: 'da_seguire', regola: 5, numeri: {} });
    expect(prova({ operazioni7: 0, operazioni30: 0, iscrittaIl: fa(6) }).regola).toBe(7);
  });

  it('6: avvio incompleto solo nel primo mese', () => {
    expect(prova({ passi: 3, iscrittaIl: fa(30) })).toEqual({
      livello: 'da_seguire',
      regola: 6,
      numeri: { passi: 3 },
    });
    expect(prova({ passi: 3, iscrittaIl: fa(31) }).regola).toBe(7);
  });

  it('7: ultimo accesso e operazioni', () => {
    expect(prova({ ultimoAccesso: fa(1) })).toEqual({
      livello: 'buono',
      regola: 7,
      numeri: { giorniAccesso: 1, operazioni7: 5 },
    });
  });

  it('i giorni di 23 e 25 ore contano uno', () => {
    expect(giorniTra('2027-03-27', '2027-03-28')).toBe(1);
    expect(giorniTra('2027-03-28', '2027-03-29')).toBe(1);
    expect(giorniTra('2027-10-30', '2027-11-01')).toBe(2);
    for (const oggi of ['2027-03-28', '2027-10-31']) {
      expect(prova({ oggi, iscrittaIl: fa(100, oggi), ultimoAccesso: fa(14, oggi) }).regola).toBe(
        2,
      );
      expect(prova({ oggi, iscrittaIl: fa(100, oggi), ultimoAccesso: fa(13, oggi) }).regola).toBe(
        4,
      );
    }
  });
});
