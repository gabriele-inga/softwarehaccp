import { describe, expect, it } from 'vitest';
import { finestre, finestreDelPunto, istanteLocale } from './pianificazione.js';
import type { Frequenza } from './punti.js';

const iso = (d: Date) => d.toISOString();
// Frequenze dei test: valori qualsiasi per provare il calcolo, non indicazioni HACCP.
const giornaliera: Frequenza = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['08:00', '16:00'],
  finestraMinuti: 120,
};

describe('istanteLocale (Europe/Rome)', () => {
  it('ora solare e legale', () => {
    expect(iso(istanteLocale(2026, 1, 15, 8, 0))).toBe('2026-01-15T07:00:00.000Z');
    expect(iso(istanteLocale(2026, 7, 15, 8, 0))).toBe('2026-07-15T06:00:00.000Z');
  });

  it('ora inesistente (salto in avanti) slitta; ora ripetuta vale la prima volta', () => {
    // 29/03/2026: alle 02:00 si passa alle 03:00.
    expect(iso(istanteLocale(2026, 3, 29, 2, 30))).toBe('2026-03-29T01:30:00.000Z');
    // 25/10/2026: alle 03:00 si torna alle 02:00; 02:30 esiste due volte.
    expect(iso(istanteLocale(2026, 10, 25, 2, 30))).toBe('2026-10-25T00:30:00.000Z');
    expect(iso(istanteLocale(2026, 10, 25, 8, 0))).toBe('2026-10-25T07:00:00.000Z');
  });
});

describe('finestre (F-029)', () => {
  it('giornaliera: orari locali, durata della finestra, intervallo [da, a)', () => {
    const f = finestre(
      giornaliera,
      new Date('2026-01-15T00:00:00Z'),
      new Date('2026-01-17T00:00:00Z'),
    );
    expect(f.map((x) => [iso(x.inizio), iso(x.fine)])).toEqual([
      ['2026-01-15T07:00:00.000Z', '2026-01-15T09:00:00.000Z'],
      ['2026-01-15T15:00:00.000Z', '2026-01-15T17:00:00.000Z'],
      ['2026-01-16T07:00:00.000Z', '2026-01-16T09:00:00.000Z'],
      ['2026-01-16T15:00:00.000Z', '2026-01-16T17:00:00.000Z'],
    ]);
    const daMetaGiornata = finestre(
      giornaliera,
      new Date('2026-01-15T10:00:00Z'),
      new Date('2026-01-16T00:00:00Z'),
    );
    expect(daMetaGiornata.map((x) => iso(x.inizio))).toEqual(['2026-01-15T15:00:00.000Z']);
  });

  it('attraverso il cambio dell’ora legale l’orario locale resta lo stesso', () => {
    const f = finestre(
      { ...giornaliera, orari: ['08:00'] },
      new Date('2026-03-28T00:00:00Z'),
      new Date('2026-03-31T00:00:00Z'),
    );
    expect(f.map((x) => iso(x.inizio))).toEqual([
      '2026-03-28T07:00:00.000Z',
      '2026-03-29T06:00:00.000Z',
      '2026-03-30T06:00:00.000Z',
    ]);
    const autunno = finestre(
      { ...giornaliera, orari: ['08:00'] },
      new Date('2026-10-24T00:00:00Z'),
      new Date('2026-10-27T00:00:00Z'),
    );
    expect(autunno.map((x) => iso(x.inizio))).toEqual([
      '2026-10-24T06:00:00.000Z',
      '2026-10-25T07:00:00.000Z',
      '2026-10-26T07:00:00.000Z',
    ]);
  });

  it('settimanale e mensile; a evento senza finestre', () => {
    // 12–18/01/2026: lunedì 12 … domenica 18.
    const settimana = finestre(
      { ...giornaliera, orari: ['09:00'], periodo: 'settimanale', giorniSettimana: [1, 5] },
      new Date('2026-01-12T00:00:00Z'),
      new Date('2026-01-19T00:00:00Z'),
    );
    expect(settimana.map((x) => iso(x.inizio))).toEqual([
      '2026-01-12T08:00:00.000Z',
      '2026-01-16T08:00:00.000Z',
    ]);
    const mese = finestre(
      { ...giornaliera, orari: ['09:00'], periodo: 'mensile', giorniMese: [1, 31] },
      new Date('2026-02-01T00:00:00Z'),
      new Date('2026-04-01T00:00:00Z'),
    );
    expect(mese.map((x) => iso(x.inizio))).toEqual([
      '2026-02-01T08:00:00.000Z',
      '2026-03-01T08:00:00.000Z',
      '2026-03-31T07:00:00.000Z',
    ]);
    expect(finestre({ tipo: 'a_evento' }, new Date(0), new Date())).toEqual([]);
  });
});

describe('finestreDelPunto', () => {
  it('nessuna finestra se disattivato, non configurato o frequenza non valida', () => {
    const adesso = new Date('2026-01-15T00:00:00Z');
    const punto = { frequenza: giornaliera, configurato: true, attivo: true };
    expect(finestreDelPunto(punto, adesso, 1)).toHaveLength(2);
    // Alle 07:30 UTC (08:30 locali) la finestra delle 08:00 è ancora aperta: si include.
    const aperta = finestreDelPunto(punto, new Date('2026-01-15T07:30:00Z'), 1);
    expect(aperta[0]?.inizio.toISOString()).toBe('2026-01-15T07:00:00.000Z');
    expect(finestreDelPunto({ ...punto, attivo: false }, adesso)).toEqual([]);
    expect(finestreDelPunto({ ...punto, configurato: false }, adesso)).toEqual([]);
    expect(finestreDelPunto({ ...punto, frequenza: { tipo: 'boh' } }, adesso)).toEqual([]);
    expect(finestreDelPunto({ ...punto, frequenza: null }, adesso)).toEqual([]);
  });
});
