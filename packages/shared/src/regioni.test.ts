import { describe, expect, it } from 'vitest';
import { schemaDatiAdempimentoRegionale } from './regionale.js';
import { CODICI_REGIONE, ESEMPI_REGIONALI, REGIONI } from './regioni.js';

describe('regioni ed esempi regionali (F-230)', () => {
  it('19 Regioni e 2 Province autonome, codici unici', () => {
    expect(REGIONI).toHaveLength(21);
    expect(new Set(CODICI_REGIONE).size).toBe(21);
  });
  it('ogni esempio è un adempimento valido, con atto e collegamento, senza diciture vietate', () => {
    const esempi = Object.values(ESEMPI_REGIONALI).flat();
    expect(esempi.length).toBeGreaterThan(0);
    for (const e of esempi) {
      expect(schemaDatiAdempimentoRegionale.safeParse(e).success).toBe(true);
      expect(e.fonte.length).toBeGreaterThan(0);
      expect(`${e.titolo} ${e.descrizione}`).not.toMatch(/conform[ei]|certificat|a norma/i);
    }
  });
  it('esempi solo per le Regioni con atto letto su fonte ufficiale (F-325, F-326, F-327, F-328, F-329)', () => {
    expect(Object.keys(ESEMPI_REGIONALI)).toHaveLength(21);
    // F-329: con il Molise tutte le Regioni e Province autonome hanno almeno un esempio.
    for (const r of CODICI_REGIONE) {
      expect(ESEMPI_REGIONALI[r]?.length).toBeGreaterThan(0);
    }
  });
});
