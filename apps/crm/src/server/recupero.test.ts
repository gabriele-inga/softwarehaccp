import { describe, expect, it } from 'vitest';
import {
  eCodiceRecupero,
  improntaCodiceRecupero,
  normalizzaCodiceRecupero,
  nuoviCodiciRecupero,
} from './recupero.js';

describe('codici di recupero (S-09)', () => {
  it('dieci, diversi, da 16 simboli (80 bit) a gruppi di quattro', () => {
    const codici = nuoviCodiciRecupero();
    expect(new Set(codici).size).toBe(10);
    for (const c of codici) {
      expect(c).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(eCodiceRecupero(normalizzaCodiceRecupero(c))).toBe(true);
    }
  });

  it('la normalizzazione toglie spazi e trattini e alza le minuscole', () => {
    const c = nuoviCodiciRecupero()[0] ?? '';
    const s = 'segreto-lungo-almeno-32-caratteri!!';
    expect(improntaCodiceRecupero(s, ` ${c.toLowerCase().replaceAll('-', ' ')} `)).toBe(
      improntaCodiceRecupero(s, c),
    );
    expect(improntaCodiceRecupero(s, c)).toMatch(/^[0-9a-f]{64}$/);
  });
});
