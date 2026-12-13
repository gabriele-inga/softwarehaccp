import { describe, expect, it } from 'vitest';
import {
  CATEGORIE_CONSERVAZIONE,
  ESEMPI_CONSERVAZIONE_TRACCIABILITA,
  erroreRegoleConservazione,
  limiteConservazione,
  schemaRegolaConservazione,
  TABELLE_CONSERVAZIONE,
} from './conservazione.js';

describe('conservazione dei dati (F-106)', () => {
  it('ogni categoria ha almeno una tabella', () => {
    for (const c of CATEGORIE_CONSERVAZIONE) expect(TABELLE_CONSERVAZIONE[c].length).toBeGreaterThan(0);
  });

  it('il registro delle attività non è mai più breve delle altre categorie', () => {
    expect(erroreRegoleConservazione({})).toBeNull();
    expect(erroreRegoleConservazione({ registrazioni: 24 })).toBeNull();
    // Registro illimitato: sempre valido.
    expect(erroreRegoleConservazione({ audit: null, registrazioni: 24 })).toBeNull();
    // Altre categorie illimitate (vuote): il registro non può avere un limite.
    expect(erroreRegoleConservazione({ audit: 60 })).toBe('AUDIT_TROPPO_BREVE');
    const tutte = Object.fromEntries(CATEGORIE_CONSERVAZIONE.map((c) => [c, 24]));
    expect(erroreRegoleConservazione(tutte)).toBeNull();
    expect(erroreRegoleConservazione({ ...tutte, documenti: 36 })).toBe('AUDIT_TROPPO_BREVE');
  });

  it('limite in mesi e valori ammessi', () => {
    expect(limiteConservazione(6, new Date('2026-12-13T10:00:00Z')).toISOString()).toBe(
      '2026-06-13T10:00:00.000Z',
    );
    expect(schemaRegolaConservazione.safeParse({ mesi: null }).success).toBe(true);
    expect(schemaRegolaConservazione.safeParse({ mesi: 0 }).success).toBe(false);
    expect(schemaRegolaConservazione.safeParse({ mesi: 1.5 }).success).toBe(false);
  });

  it('gli esempi hanno una fonte ufficiale e non promettono conformità', () => {
    for (const e of ESEMPI_CONSERVAZIONE_TRACCIABILITA) {
      expect(new URL(e.url).hostname).toMatch(/(europa\.eu|regione\.sardegna\.it)$/);
      expect(`${e.testo} ${e.fonte}`).not.toMatch(/\b(conform|certificat|a norma)/i);
    }
  });
});
