import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  COLONNE_STATISTICHE,
  colonneStatistica,
  periodoRapidoStatistiche,
  PERIODI_RAPIDI_STATISTICHE,
  schemaFiltriStatistiche,
  sommaQuantitaMillesimi,
  sommaValoriLotti,
  totaliStatistica,
  valoreAlCostoLotto,
} from './statistiche.js';

describe('statistiche (F-208)', () => {
  it('periodi rapidi', () => {
    expect(periodoRapidoStatistiche('oggi', '2026-03-01')).toEqual({
      dal: '2026-03-01',
      al: '2026-03-01',
    });
    expect(periodoRapidoStatistiche('settimana', '2026-03-01')).toEqual({
      dal: '2026-02-23',
      al: '2026-03-01',
    });
    expect(periodoRapidoStatistiche('trentaGiorni', '2026-03-01')).toEqual({
      dal: '2026-01-31',
      al: '2026-03-01',
    });
    expect(periodoRapidoStatistiche('mese', '2026-03-15')).toEqual({
      dal: '2026-03-01',
      al: '2026-03-15',
    });
    expect(periodoRapidoStatistiche('meseScorso', '2026-03-15')).toEqual({
      dal: '2026-02-01',
      al: '2026-02-28',
    });
    expect(periodoRapidoStatistiche('meseScorso', '2026-01-10')).toEqual({
      dal: '2025-12-01',
      al: '2025-12-31',
    });
    expect(periodoRapidoStatistiche('anno', '2026-03-15')).toEqual({
      dal: '2026-01-01',
      al: '2026-03-15',
    });
  });

  it('ogni periodo rapido è un filtro valido', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date('2000-01-01'), max: new Date('2100-12-31'), noInvalidDate: true }),
        fc.constantFrom(...PERIODI_RAPIDI_STATISTICHE),
        (d, p) => {
          const oggi = d.toISOString().slice(0, 10);
          const r = periodoRapidoStatistiche(p, oggi);
          expect(schemaFiltriStatistiche.safeParse({ tipo: 'produzione', ...r }).success).toBe(
            true,
          );
        },
      ),
    );
  });

  it('filtri: date in ordine e periodo al massimo di un anno', () => {
    const ok = (dal: string, al: string) =>
      schemaFiltriStatistiche.safeParse({ tipo: 'consumi', dal, al }).success;
    expect(ok('2026-01-01', '2026-12-31')).toBe(true);
    expect(ok('2026-01-02', '2026-01-01')).toBe(false);
    expect(ok('2024-01-01', '2025-01-01')).toBe(false);
  });

  it('valore al costo del lotto con le unità convertibili', () => {
    expect(valoreAlCostoLotto(500, 'g', { costoUnitario: 12.2, unita: 'kg' })?.toNumber()).toBe(
      6.1,
    );
    expect(valoreAlCostoLotto(2, 'l', { costoUnitario: 9.5, unita: 'l' })?.toNumber()).toBe(19);
    expect(valoreAlCostoLotto(2, 'pz', { costoUnitario: 1, unita: 'kg' })).toBeNull();
    expect(valoreAlCostoLotto(null, 'kg', { costoUnitario: 1, unita: 'kg' })).toBeNull();
    expect(valoreAlCostoLotto(1, 'kg', null)).toBeNull();
  });

  it('somme dei valori ai centesimi, con le voci senza costo segnalate', () => {
    const { valori, incompleto } = sommaValoriLotti([
      { chiave: 'a', quantita: 0.1, unita: 'kg', costo: { costoUnitario: 0.2, unita: 'kg' } },
      { chiave: 'a', quantita: 0.2, unita: 'kg', costo: { costoUnitario: 0.1, unita: 'kg' } },
      { chiave: 'b', quantita: 1, unita: 'kg', costo: null },
    ]);
    expect(valori.get('a')).toBe(0.04);
    expect(valori.get('b')).toBeNull();
    expect(incompleto).toBe(true);
    expect(sommaQuantitaMillesimi([0.1, 0.2])).toBe(0.3);
  });

  it('totali solo delle colonne previste; colonne economiche tolte senza anagrafica', () => {
    const colonne = colonneStatistica('consumi', true);
    expect(
      totaliStatistica(colonne, [
        { materia: 'x', lotti: 2, quantita: 1, unita: 'kg', valore: 0.1 },
        { materia: 'y', lotti: 1, quantita: 3, unita: 'l', valore: 0.2 },
      ]),
    ).toEqual({ materia: null, lotti: 3, quantita: null, unita: null, valore: 0.3 });
    expect(totaliStatistica(colonne, [])).toBeNull();
    expect(colonneStatistica('consumi', false).map((c) => c.chiave)).not.toContain('valore');
    expect(colonneStatistica('costi', false).some((c) => c.economica)).toBe(false);
    for (const colonne of Object.values(COLONNE_STATISTICHE)) {
      expect(new Set(colonne.map((c) => c.chiave)).size).toBe(colonne.length);
    }
  });
});
