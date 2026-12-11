/** F-172: schemi del link in sola lettura per l'organo di controllo. */
import { describe, expect, it } from 'vitest';
import {
  DURATA_ACCESSO_ISPETTORE_PREDEFINITA_ORE,
  DURATE_ACCESSO_ISPETTORE_ORE,
  FORMATO_TOKEN_ISPETTORE,
  schemaNuovoAccessoIspettore,
  SEZIONI_ACCESSO_ISPETTORE_PREDEFINITE,
  SEZIONI_CON_DATI_PERSONALI,
} from './accesso-ispettore.js';

describe('accesso dell’organo di controllo', () => {
  it('la selezione proposta non contiene sezioni con dati personali', () => {
    expect(SEZIONI_ACCESSO_ISPETTORE_PREDEFINITE.length).toBeGreaterThan(0);
    for (const s of SEZIONI_CON_DATI_PERSONALI)
      expect(SEZIONI_ACCESSO_ISPETTORE_PREDEFINITE).not.toContain(s);
    expect(DURATE_ACCESSO_ISPETTORE_ORE).toContain(DURATA_ACCESSO_ISPETTORE_PREDEFINITA_ORE);
  });

  it('valida sezioni, durata e periodo', () => {
    const ok = { sezioni: ['registri'], durataOre: 8 };
    expect(schemaNuovoAccessoIspettore.safeParse(ok).success).toBe(true);
    expect(schemaNuovoAccessoIspettore.safeParse({ ...ok, sezioni: [] }).success).toBe(false);
    expect(schemaNuovoAccessoIspettore.safeParse({ ...ok, sezioni: ['altro'] }).success).toBe(
      false,
    );
    expect(schemaNuovoAccessoIspettore.safeParse({ ...ok, durataOre: 1000 }).success).toBe(false);
    expect(schemaNuovoAccessoIspettore.safeParse({ ...ok, dal: '2026-01-01' }).success).toBe(false);
    expect(
      schemaNuovoAccessoIspettore.safeParse({ ...ok, dal: '2026-02-01', al: '2026-01-01' }).success,
    ).toBe(false);
    expect(
      schemaNuovoAccessoIspettore.safeParse({ ...ok, dal: '2025-01-01', al: '2026-06-01' }).success,
    ).toBe(false);
    expect(
      schemaNuovoAccessoIspettore.safeParse({ ...ok, dal: '2026-01-01', al: '2026-01-31' }).success,
    ).toBe(true);
  });

  it('formato del token: 43 caratteri base64url', () => {
    expect(FORMATO_TOKEN_ISPETTORE.test('a'.repeat(43))).toBe(true);
    expect(FORMATO_TOKEN_ISPETTORE.test('a'.repeat(42))).toBe(false);
    expect(FORMATO_TOKEN_ISPETTORE.test(`${'a'.repeat(42)}/`)).toBe(false);
  });
});
