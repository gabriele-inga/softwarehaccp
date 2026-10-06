import { describe, expect, it } from 'vitest';
import {
  MODELLI_DOCUMENTO_PIATTAFORMA,
  schemaDatiModelloDocumento,
  schemaSezioniDocumento,
} from './modelli-documento.js';

describe('modelli di documento', () => {
  it('i modelli della piattaforma sono validi, marcati come esempio e senza diciture di conformità', () => {
    for (const m of MODELLI_DOCUMENTO_PIATTAFORMA) {
      expect(schemaSezioniDocumento.safeParse(m.sezioni).success, m.codice).toBe(true);
      expect(m.titolo).toMatch(/\(esempio\)$/);
      expect(JSON.stringify(m).toLowerCase()).not.toMatch(
        /certificat|\ba norma\b|conformità garantita/,
      );
    }
  });

  it('scelta senza opzioni, tabella senza colonne e id ripetuti non sono validi', () => {
    const sezione = (campi: object[]) => ({ titolo: 'S', campi });
    const prova = (campi: object[]) =>
      schemaDatiModelloDocumento.safeParse({ titolo: 'M', sezioni: [sezione(campi)] }).success;
    expect(prova([{ id: 'a', etichetta: 'A', tipo: 'scelta' }])).toBe(false);
    expect(prova([{ id: 'a', etichetta: 'A', tipo: 'tabella' }])).toBe(false);
    expect(
      prova([
        { id: 'a', etichetta: 'A', tipo: 'testo' },
        { id: 'a', etichetta: 'B', tipo: 'data' },
      ]),
    ).toBe(false);
    expect(prova([{ id: 'a', etichetta: 'A', tipo: 'scelta', opzioni: ['Sì'] }])).toBe(true);
  });
});
