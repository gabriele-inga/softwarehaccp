import { describe, expect, it } from 'vitest';
import { prossimaData, schemaNuovoIntervento } from './manutenzioni.js';

describe('manutenzioni (F-048)', () => {
  it('prossima data per giorni, settimane e mesi (fine mese)', () => {
    expect(prossimaData('2026-10-02', { ogni: 10, unita: 'giorni' })).toBe('2026-10-12');
    expect(prossimaData('2026-12-28', { ogni: 1, unita: 'settimane' })).toBe('2027-01-04');
    expect(prossimaData('2026-10-02', { ogni: 6, unita: 'mesi' })).toBe('2027-04-02');
    expect(prossimaData('2027-01-31', { ogni: 1, unita: 'mesi' })).toBe('2027-02-28');
    expect(prossimaData('2028-01-31', { ogni: 1, unita: 'mesi' })).toBe('2028-02-29');
    expect(prossimaData('2026-11-30', { ogni: 3, unita: 'mesi' })).toBe('2027-02-28');
  });

  it('programmato solo con piano; NC solo con esito negativo', () => {
    const base = { eseguitoIl: '2026-10-01', eseguitoDaTesto: 'Ditta', esito: 'positivo' };
    expect(schemaNuovoIntervento.safeParse({ ...base, tipo: 'programmata' }).success).toBe(false);
    expect(schemaNuovoIntervento.safeParse({ ...base, tipo: 'straordinaria' }).success).toBe(true);
    expect(
      schemaNuovoIntervento.safeParse({ ...base, tipo: 'straordinaria', apriNc: true }).success,
    ).toBe(false);
  });
});
