import { describe, expect, it } from 'vitest';
import { statoCliente } from './persone.js';

describe('statoCliente (F-403, B-08)', () => {
  const base = { punti: 4, puntiDaConfigurare: 0, ncAperte: 0, mancati: 0, scadenze: 0 };
  it('NC, controlli mancati e scadenze prevalgono su «da configurare»', () => {
    expect(statoCliente({ ...base, puntiDaConfigurare: 2, ncAperte: 20 })).toBe('attenzione');
    expect(statoCliente({ ...base, punti: 0, mancati: 1 })).toBe('attenzione');
    expect(statoCliente({ ...base, puntiDaConfigurare: 1, scadenze: 4 })).toBe('attenzione');
  });
  it('senza problemi: da configurare o in ordine', () => {
    expect(statoCliente({ ...base, puntiDaConfigurare: 1 })).toBe('da_configurare');
    expect(statoCliente({ ...base, punti: 0 })).toBe('da_configurare');
    expect(statoCliente(base)).toBe('in_ordine');
  });
});
