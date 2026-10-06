import { describe, expect, it } from 'vitest';
import { periodoPrecedente, schemaFiltriConfronto } from './report.js';

describe('report di confronto', () => {
  it('periodo precedente di uguale durata', () => {
    expect(periodoPrecedente('2026-10-01', '2026-10-31')).toEqual({
      dal: '2026-08-31',
      al: '2026-09-30',
    });
    expect(periodoPrecedente('2026-03-01', '2026-03-01')).toEqual({
      dal: '2026-02-28',
      al: '2026-02-28',
    });
  });
  it('periodi rovesciati, troppo lunghi o confronto a metà non sono validi', () => {
    const ok = (f: object) => schemaFiltriConfronto.safeParse(f).success;
    expect(ok({ dal: '2026-10-02', al: '2026-10-01' })).toBe(false);
    expect(ok({ dal: '2025-01-01', al: '2026-06-01' })).toBe(false);
    expect(ok({ dal: '2026-10-01', al: '2026-10-31', confrontoDal: '2026-09-01' })).toBe(false);
    expect(
      ok({
        dal: '2026-10-01',
        al: '2026-10-31',
        confrontoDal: '2025-10-01',
        confrontoAl: '2025-10-31',
      }),
    ).toBe(true);
  });
});
