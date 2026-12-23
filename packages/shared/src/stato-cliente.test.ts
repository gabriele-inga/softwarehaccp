import { describe, expect, it } from 'vitest';
import { registrazioniFerme, statoCliente } from './persone.js';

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
  it('F-433: le registrazioni ferme mettono il cliente in attenzione', () => {
    expect(statoCliente({ ...base, registrazioniFerme: true })).toBe('attenzione');
    expect(statoCliente({ ...base, registrazioniFerme: false })).toBe('in_ordine');
  });
});

describe('registrazioniFerme (F-433)', () => {
  const adesso = Date.parse('2026-12-23T12:00:00Z');
  it('ferme solo con controlli attesi nel periodo', () => {
    expect(registrazioniFerme({ ultimaRegistrazione: null, attesiNelPeriodo: 0 }, 3, adesso)).toBe(
      false,
    );
    expect(registrazioniFerme({ ultimaRegistrazione: null, attesiNelPeriodo: 2 }, 3, adesso)).toBe(
      true,
    );
  });
  it('la soglia in giorni dall’ultima registrazione', () => {
    const r = (iso: string, giorni: number) =>
      registrazioniFerme({ ultimaRegistrazione: iso, attesiNelPeriodo: 5 }, giorni, adesso);
    expect(r('2026-12-20T13:00:00Z', 3)).toBe(false);
    expect(r('2026-12-20T12:00:00Z', 3)).toBe(true);
    expect(r('2026-12-20T12:00:00Z', 7)).toBe(false);
  });
});
