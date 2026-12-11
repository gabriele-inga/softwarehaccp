import { describe, expect, it } from 'vitest';
import { schemaRichiestaEtichettaInterna, scadenzaInterna } from './etichette-interne.js';

describe('etichette interne (F-103)', () => {
  it('somma la durata al giorno di preparazione, anche a cavallo di mese e anno', () => {
    expect(scadenzaInterna('2026-12-11', 3)).toBe('2026-12-14');
    expect(scadenzaInterna('2026-12-30', 5)).toBe('2027-01-04');
    expect(scadenzaInterna('2028-02-28', 1)).toBe('2028-02-29');
    expect(scadenzaInterna('2026-12-11', 0)).toBe('2026-12-11');
  });

  it('senza durata configurata la data resta vuota', () => {
    expect(scadenzaInterna('2026-12-11', null)).toBeNull();
  });

  it('accetta da 1 a 100 copie e una data valida', () => {
    expect(schemaRichiestaEtichettaInterna.safeParse({ copie: 0 }).success).toBe(false);
    expect(schemaRichiestaEtichettaInterna.safeParse({ copie: 101 }).success).toBe(false);
    expect(
      schemaRichiestaEtichettaInterna.safeParse({ copie: 2, scadenza: '2026-13-01' }).success,
    ).toBe(false);
    expect(
      schemaRichiestaEtichettaInterna.safeParse({ copie: 2, scadenza: null, conservazione: null })
        .success,
    ).toBe(true);
  });
});
