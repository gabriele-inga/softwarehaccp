import { describe, expect, it } from 'vitest';
import { normalizzaPartitaIva, schemaDatiFornitore } from './fornitori.js';

describe('fornitori (F-038)', () => {
  it('partita IVA: 11 cifre con cifra di controllo; spazi e prefisso IT tollerati', () => {
    // Numeri costruiti per la prova (cifra di controllo calcolata), non di aziende reali.
    expect(normalizzaPartitaIva('12345678903')).toBe('12345678903');
    expect(normalizzaPartitaIva('IT 123 456 789 03')).toBe('12345678903');
    expect(normalizzaPartitaIva('00000000000')).toBe('00000000000');
    expect(normalizzaPartitaIva('12345678901')).toBeNull();
    expect(normalizzaPartitaIva('1234567890')).toBeNull();
    expect(normalizzaPartitaIva('abcdefghijk')).toBeNull();
  });

  it('dati: P.IVA facoltativa ma valida se presente; categorie senza doppioni; vuoti ⇒ null', () => {
    expect(
      schemaDatiFornitore.parse({
        ragioneSociale: ' Latteria Rossi ',
        partitaIva: '',
        categorie: ['Latticini', 'Latticini'],
        contatti: { email: '', telefono: '051 123456' },
        note: '',
      }),
    ).toEqual({
      ragioneSociale: 'Latteria Rossi',
      partitaIva: null,
      categorie: ['Latticini'],
      contatti: { email: null, telefono: '051 123456' },
      note: null,
    });
    expect(schemaDatiFornitore.safeParse({ ragioneSociale: 'X', partitaIva: '123' }).success).toBe(
      false,
    );
    expect(schemaDatiFornitore.safeParse({ ragioneSociale: '' }).success).toBe(false);
  });
});
