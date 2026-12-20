import { describe, expect, it } from 'vitest';
import { codiceIn, nuovoSegreto, secondoFattoreNuovo, verificaCodice } from './totp.js';

describe('codice a 6 cifre (S-06)', () => {
  const segreto = nuovoSegreto();
  const t = new Date('2026-12-20T10:00:15Z');

  it('segreto di 160 bit', () => {
    expect(segreto).toMatch(/^[A-Z2-7]{32}$/);
  });

  it('vale nell’intervallo e in quelli accanto, non oltre; restituisce l’intervallo', () => {
    const passo = Math.floor(t.getTime() / 30_000);
    expect(verificaCodice(segreto, codiceIn(segreto, t), t)).toBe(passo);
    const prima = new Date(t.getTime() - 30_000);
    expect(verificaCodice(segreto, codiceIn(segreto, prima), t)).toBe(passo - 1);
    const lontano = new Date(t.getTime() - 90_000);
    expect(verificaCodice(segreto, codiceIn(segreto, lontano), t)).toBeNull();
    expect(verificaCodice(segreto, '12345', t)).toBeNull();
  });

  it('QR: matrice quadrata di booleani senza margine e indirizzo otpauth', () => {
    const q = secondoFattoreNuovo(segreto, 'op@example.test');
    expect(q.otpauth).toMatch(/^otpauth:\/\/totp\//);
    expect(q.chiave).toBe(segreto);
    const lato = q.matrice.length;
    expect(lato).toBeGreaterThanOrEqual(21);
    for (const riga of q.matrice) {
      expect(riga).toHaveLength(lato);
      for (const v of riga) expect(typeof v).toBe('boolean');
    }
    // Il QR inizia con il riquadro di posizione: niente margine bianco attorno.
    expect(q.matrice[0]?.slice(0, 7)).toEqual(Array(7).fill(true));
  });
});
