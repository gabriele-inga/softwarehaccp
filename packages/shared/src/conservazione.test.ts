import { describe, expect, it } from 'vitest';
import {
  categoriePiuLungheDellAudit,
  limiteConservazione,
  schemaModificaConservazione,
} from './conservazione.js';

describe('limiteConservazione', () => {
  it('conta i mesi all’indietro, anche attraverso l’anno', () => {
    expect(limiteConservazione('2026-12-13', 6)).toBe('2026-06-13');
    expect(limiteConservazione('2026-03-15', 3)).toBe('2025-12-15');
    expect(limiteConservazione('2026-12-13', 120)).toBe('2016-12-13');
  });
  it('a fine mese si ferma all’ultimo giorno del mese di arrivo', () => {
    expect(limiteConservazione('2026-03-31', 1)).toBe('2026-02-28');
    expect(limiteConservazione('2024-03-31', 1)).toBe('2024-02-29');
    expect(limiteConservazione('2026-05-31', 1)).toBe('2026-04-30');
  });
});

describe('categoriePiuLungheDellAudit', () => {
  it('audit illimitato: sempre valido', () => {
    expect(categoriePiuLungheDellAudit([{ categoria: 'registrazioni', mesi: 12 }])).toEqual([]);
  });
  it('audit limitato: le altre categorie non possono durare di più né essere illimitate', () => {
    const tutte = (mesi: number | null) =>
      (
        [
          'registrazioni',
          'non_conformita',
          'piano',
          'tracciabilita',
          'documenti',
          'formazione',
        ] as const
      ).map((categoria) => ({ categoria, mesi }));
    expect(categoriePiuLungheDellAudit([...tutte(24), { categoria: 'audit', mesi: 24 }])).toEqual(
      [],
    );
    expect(
      categoriePiuLungheDellAudit([
        ...tutte(24),
        { categoria: 'piano', mesi: 36 },
        { categoria: 'audit', mesi: 24 },
      ]),
    ).toEqual(['piano']);
    expect(categoriePiuLungheDellAudit([{ categoria: 'audit', mesi: 24 }])).toHaveLength(6);
  });
});

describe('schemaModificaConservazione', () => {
  it('mesi interi 1–1200 o vuoto, categorie note e non ripetute', () => {
    const ok = (regole: unknown) => schemaModificaConservazione.safeParse({ regole }).success;
    expect(ok([{ categoria: 'audit', mesi: null }])).toBe(true);
    expect(ok([{ categoria: 'audit', mesi: 1200 }])).toBe(true);
    expect(ok([{ categoria: 'audit', mesi: 0 }])).toBe(false);
    expect(ok([{ categoria: 'audit', mesi: 2.5 }])).toBe(false);
    expect(ok([{ categoria: 'altro', mesi: 3 }])).toBe(false);
    expect(ok([])).toBe(false);
    expect(
      ok([
        { categoria: 'audit', mesi: 3 },
        { categoria: 'audit', mesi: 4 },
      ]),
    ).toBe(false);
  });
});
