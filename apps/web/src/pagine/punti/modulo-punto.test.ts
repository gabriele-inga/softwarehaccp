import { describe, expect, it } from 'vitest';
import type { CampoModello } from '@haccp/shared';
import {
  frequenzaDaStato,
  leggiNumero,
  limitiDaStato,
  statoFrequenza,
  statoLimiti,
} from './modulo-punto.js';

const campi: CampoModello[] = [
  { chiave: 't', etichetta: 'T', tipo: 'numero', obbligatorio: true },
  { chiave: 'ok', etichetta: 'OK', tipo: 'si_no', obbligatorio: true },
  { chiave: 's', etichetta: 'S', tipo: 'scelta_singola', opzioni: ['A', 'B'], obbligatorio: false },
];

describe('modulo del punto di controllo (F-137)', () => {
  it('numeri con la virgola; vuoto = nessun limite', () => {
    expect(leggiNumero('3,5')).toBe(3.5);
    expect(leggiNumero(' -18 ')).toBe(-18);
    expect(leggiNumero('')).toBeUndefined();
    expect(leggiNumero('abc')).toBeNaN();
    expect(leggiNumero('1e3')).toBeNaN();
    expect(leggiNumero('1.000')).toBe(1000);
  });

  it('limiti andata e ritorno, senza valori inventati', () => {
    const vuoto = statoLimiti(campi, {});
    const di = (k: string) => {
      const v = vuoto[k];
      if (!v) throw new Error(k);
      return v;
    };
    expect(limitiDaStato(campi, vuoto)).toEqual({ limiti: {}, errori: {} });
    const stato = {
      ...vuoto,
      t: { ...di('t'), max: '4,5' },
      ok: { ...di('ok'), atteso: 'si' as const },
      s: { ...di('s'), ammessi: ['A'] },
    };
    const { limiti } = limitiDaStato(campi, stato);
    expect(limiti).toEqual({ t: { max: 4.5 }, ok: { atteso: true }, s: { ammessi: ['A'] } });
    expect(statoLimiti(campi, limiti)['t']).toMatchObject({ min: '', max: '4,5' });
    expect(limitiDaStato(campi, { ...stato, t: { ...stato.t, min: 'x' } }).errori).toEqual({
      t: 'numeroNonValido',
    });
  });

  it('frequenza: non definita, a evento, ricorrente con orari e giorni', () => {
    expect(frequenzaDaStato(statoFrequenza(null))).toEqual({ frequenza: null });
    const base = {
      ...statoFrequenza(null),
      tipo: 'ricorrente' as const,
      orari: '8:00, 16:30',
      finestraMinuti: '90',
    };
    expect(frequenzaDaStato(base)).toEqual({
      frequenza: {
        tipo: 'ricorrente',
        periodo: 'giornaliera',
        orari: ['08:00', '16:30'],
        finestraMinuti: 90,
      },
    });
    expect(frequenzaDaStato({ ...base, orari: '25:00' })).toEqual({ errore: 'orariNonValidi' });
    // F-400 (collaudo «Nuovo cliente»): l'orario con il punto è accettato.
    expect(frequenzaDaStato({ ...base, orari: '18.30, 8.00' })).toMatchObject({
      frequenza: { orari: ['18:30', '08:00'] },
    });
    expect(frequenzaDaStato({ ...base, finestraMinuti: '' })).toEqual({
      errore: 'finestraNonValida',
    });
    expect(frequenzaDaStato({ ...base, periodo: 'settimanale' })).toEqual({
      errore: 'giorniNonValidi',
    });
    expect(frequenzaDaStato({ ...base, periodo: 'mensile', giorniMese: '15, 1' })).toMatchObject({
      frequenza: { giorniMese: [1, 15] },
    });
  });

  it('F-408: finestra e giorni del mese letti con il lettore unico', () => {
    const base = {
      ...statoFrequenza(null),
      tipo: 'ricorrente' as const,
      orari: '8:00',
      finestraMinuti: '90',
    };
    expect(frequenzaDaStato({ ...base, finestraMinuti: '1.000' })).toMatchObject({
      frequenza: { finestraMinuti: 1000 },
    });
    expect(frequenzaDaStato({ ...base, finestraMinuti: '90,' })).toMatchObject({
      frequenza: { finestraMinuti: 90 },
    });
    for (const f of ['1e3', '2.000', '-5', '1,5'])
      expect(frequenzaDaStato({ ...base, finestraMinuti: f })).toEqual({
        errore: 'finestraNonValida',
      });
    expect(frequenzaDaStato({ ...base, periodo: 'mensile', giorniMese: '1e1' })).toEqual({
      errore: 'giorniNonValidi',
    });
  });
});
