/** Stato della scadenza dei documenti (F-055/F-057): bordi del preavviso e del giorno stesso. */
import { describe, expect, it } from 'vitest';
import { statoScadenza } from './documenti.js';

describe('stato della scadenza', () => {
  it('valido fino al giorno di scadenza compreso, poi scaduto', () => {
    expect(statoScadenza('2026-10-10', null, '2026-10-10')).toBe('valido');
    expect(statoScadenza('2026-10-10', null, '2026-10-11')).toBe('scaduto');
    expect(statoScadenza(null, 30, '2026-10-11')).toBe('nessuna');
  });
  it('in scadenza entro il preavviso (bordo compreso), solo se configurato', () => {
    // ESEMPIO – preavviso di 30 giorni usato solo per provare il calcolo.
    expect(statoScadenza('2026-11-09', 30, '2026-10-10')).toBe('in_scadenza');
    expect(statoScadenza('2026-11-10', 30, '2026-10-10')).toBe('valido');
    expect(statoScadenza('2026-10-10', 30, '2026-10-10')).toBe('in_scadenza');
    expect(statoScadenza('2026-10-11', null, '2026-10-10')).toBe('valido');
    // Cambio dell'ora legale: si contano i giorni di calendario.
    expect(statoScadenza('2026-10-26', 1, '2026-10-25')).toBe('in_scadenza');
  });
});
