import { describe, expect, it } from 'vitest';
import {
  inizioFinestra,
  schemaFiltriCruscottoProduzione,
  scadeEntro,
  serieLottiAlGiorno,
} from './cruscotto-produzione.js';

describe('cruscotto di produzione (F-245)', () => {
  it('finestra di 30 giorni che termina oggi, anche a cavallo d’anno', () => {
    expect(inizioFinestra('2027-01-10', 30)).toBe('2026-12-12');
    expect(inizioFinestra('2026-12-12', 1)).toBe('2026-12-12');
  });

  it('serie giornaliera completa con zero nei giorni vuoti', () => {
    expect(
      serieLottiAlGiorno('2026-12-30', '2027-01-02', [
        { giorno: '2026-12-31', lotti: 3 },
        { giorno: '2027-01-02', lotti: 1 },
      ]),
    ).toEqual([
      { giorno: '2026-12-30', lotti: 0 },
      { giorno: '2026-12-31', lotti: 3 },
      { giorno: '2027-01-01', lotti: 0 },
      { giorno: '2027-01-02', lotti: 1 },
    ]);
  });

  it('scadenza entro N giorni (compresi i già scaduti), senza data esclusa', () => {
    expect(scadeEntro('2026-12-19', '2026-12-12', 7)).toBe(true);
    expect(scadeEntro('2026-12-20', '2026-12-12', 7)).toBe(false);
    expect(scadeEntro('2026-12-01', '2026-12-12', 0)).toBe(true);
    expect(scadeEntro(null, '2026-12-12', 365)).toBe(false);
  });

  it('filtri: giorni proposti se assenti, limiti rispettati', () => {
    expect(schemaFiltriCruscottoProduzione.parse({}).giorni).toBe(7);
    expect(schemaFiltriCruscottoProduzione.parse({ giorni: '14' }).giorni).toBe(14);
    expect(schemaFiltriCruscottoProduzione.safeParse({ giorni: '400' }).success).toBe(false);
    expect(schemaFiltriCruscottoProduzione.safeParse({ giorni: '-1' }).success).toBe(false);
  });
});
