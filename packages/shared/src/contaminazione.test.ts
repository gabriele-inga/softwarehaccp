/** F-321: la pulizia è richiesta solo per gli allergeni con attrezzature o contenitori condivisi. */
import { describe, expect, it } from 'vitest';
import { pulizieRichieste, schemaDatiContaminazione } from './contaminazione.js';

describe('contaminazione crociata (F-321)', () => {
  it('pulizieRichieste', () => {
    expect(pulizieRichieste('allergene', ['separazione_temporale'])).toBe(true);
    expect(pulizieRichieste('allergene', ['pulizia'])).toBe(false);
    expect(pulizieRichieste('allergene', ['utensili_dedicati'])).toBe(false);
    expect(pulizieRichieste('allergene', ['contenitori_dedicati'])).toBe(false);
    expect(pulizieRichieste('crudo_cotto', ['separazione_spaziale'])).toBe(false);
  });
  it('schema: almeno una misura, niente doppioni, pulizia per gli allergeni condivisi', () => {
    const base = {
      sorgente: 'A',
      destinazione: 'B',
      tipo: 'allergene',
      categoriaPericolo: 'allergene',
    } as const;
    expect(schemaDatiContaminazione.safeParse({ ...base, misure: [] }).success).toBe(false);
    expect(
      schemaDatiContaminazione.safeParse({ ...base, misure: ['pulizia', 'pulizia'] }).success,
    ).toBe(false);
    expect(
      schemaDatiContaminazione.safeParse({ ...base, misure: ['separazione_spaziale'] }).success,
    ).toBe(false);
    expect(schemaDatiContaminazione.safeParse({ ...base, misure: ['pulizia'] }).success).toBe(true);
  });
});
