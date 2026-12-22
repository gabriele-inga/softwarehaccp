import type { Cliente } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { ordinaClienti } from './ordina.js';

const cliente = (ragioneSociale: string, extra: Partial<Cliente>): Cliente => ({
  tenantId: '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  ragioneSociale,
  sedi: 1,
  punti: 3,
  puntiDaConfigurare: 0,
  ncAperte: 0,
  mancati: 0,
  scadenze: 0,
  stato: 'in_ordine',
  ...extra,
});

describe('ordinaClienti (F-403)', () => {
  it('prima chi ha più problemi, poi da configurare, poi in ordine', () => {
    const elenco = ordinaClienti([
      cliente('Zeta', {}),
      cliente('Bar', { puntiDaConfigurare: 1, stato: 'da_configurare' }),
      cliente('Osteria', { mancati: 2, stato: 'attenzione' }),
      cliente('Trattoria', { ncAperte: 20, puntiDaConfigurare: 2, stato: 'attenzione' }),
      cliente('Alfa', {}),
    ]);
    expect(elenco.map((c) => c.ragioneSociale)).toEqual([
      'Trattoria',
      'Osteria',
      'Bar',
      'Alfa',
      'Zeta',
    ]);
  });
});
