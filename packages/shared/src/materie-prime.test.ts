import { describe, expect, it } from 'vitest';
import {
  ALLERGENI_UE,
  CODICI_ALLERGENI,
  CODICI_NUTRIENTI,
  mancanzeScheda,
  NUTRIENTI_OBBLIGATORI,
  NUTRIENTI_UE,
  nutrientiMancanti,
  ordinaAllergeni,
  schemaDatiSchedaMateria,
  tracceDoppie,
} from './materie-prime.js';

describe('dati normativi (F-301)', () => {
  it('i 14 allergeni dell’Allegato II, punti 1–14 in ordine, codici unici', () => {
    expect(ALLERGENI_UE).toHaveLength(14);
    expect(ALLERGENI_UE.map((a) => a.punto)).toEqual([...Array(14).keys()].map((i) => i + 1));
    expect(ALLERGENI_UE.map((a) => a.codice)).toEqual([...CODICI_ALLERGENI]);
    // Punto 12: soglia del testo di legge (10 mg/kg o 10 mg/litro di SO2 totale).
    expect(ALLERGENI_UE[11]?.testo).toContain('10 mg/kg o 10 mg/litro');
  });

  it('nutrienti: obbligatori dell’art. 30 par. 1 nell’ordine dell’Allegato XV', () => {
    expect(NUTRIENTI_UE.map((n) => n.codice)).toEqual([...CODICI_NUTRIENTI]);
    expect(NUTRIENTI_OBBLIGATORI).toEqual([
      'energia_kj',
      'energia_kcal',
      'grassi',
      'grassi_saturi',
      'carboidrati',
      'zuccheri',
      'proteine',
      'sale',
    ]);
  });
});

describe('scheda della materia prima (F-301)', () => {
  it('dati mancanti: allergeni non indicati ≠ nessun allergene', () => {
    const base = { nutrienti: {}, costoAcquisto: null, costoUnita: null };
    expect(mancanzeScheda({ ...base, allergeni: null })).toEqual([
      'allergeni',
      'nutrienti',
      'costo',
    ]);
    expect(mancanzeScheda({ ...base, allergeni: [] })).toEqual(['nutrienti', 'costo']);
    const completi = Object.fromEntries(NUTRIENTI_OBBLIGATORI.map((c) => [c, 0]));
    expect(
      mancanzeScheda({ nutrienti: completi, allergeni: [], costoAcquisto: 1, costoUnita: 'kg' }),
    ).toEqual([]);
    expect(nutrientiMancanti({ ...completi, sale: undefined })).toEqual(['sale']);
  });

  it('ordine di Allegato II, tracce doppie, validazione', () => {
    expect(ordinaAllergeni(['molluschi', 'latte', 'glutine', 'latte'])).toEqual([
      'glutine',
      'latte',
      'molluschi',
    ]);
    expect(tracceDoppie(['latte', 'uova'], ['uova', 'soia'])).toEqual(['uova']);
    expect(tracceDoppie(null, ['uova'])).toEqual([]);
    expect(schemaDatiSchedaMateria.safeParse({ allergeni: ['noci'] }).success).toBe(false);
    expect(schemaDatiSchedaMateria.safeParse({ nutrienti: { vitamina_c: 1 } }).success).toBe(false);
    expect(schemaDatiSchedaMateria.safeParse({ nutrienti: { sale: 1.2 } }).success).toBe(true);
  });
});
