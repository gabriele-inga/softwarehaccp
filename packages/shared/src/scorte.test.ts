/** F-241: scadenza proposta dalla durata e calcolo della giacenza rispetto alla scorta minima. */
import { describe, expect, it } from 'vitest';
import {
  calcolaScorta,
  lottoScaduto,
  scadenzaProposta,
  schemaDatiMateriaPrima,
  schemaDatiScortaMinima,
  schemaMateriaPrima,
} from './lotti.js';

describe('scadenzaProposta', () => {
  it('data + durata, anche a cavallo di mese e anno bisestile', () => {
    expect(scadenzaProposta('2026-12-12', 5)).toBe('2026-12-17');
    expect(scadenzaProposta('2026-12-30', 3)).toBe('2027-01-02');
    expect(scadenzaProposta('2028-02-27', 2)).toBe('2028-02-29');
  });
  it('senza durata o con data non valida nessuna proposta', () => {
    expect(scadenzaProposta('2026-12-12', null)).toBeNull();
    expect(scadenzaProposta('', 3)).toBeNull();
    expect(scadenzaProposta('12/12/2026', 3)).toBeNull();
  });
});

describe('calcolaScorta', () => {
  const minimo = { minimo: 10, unita: 'kg' };
  it('somma solo i lotti non esauriti nella stessa unità (maiuscole e spazi ignorati)', () => {
    expect(
      calcolaScorta(minimo, [
        { quantita: 2.1, unita: 'kg', esaurito: false },
        { quantita: 0.2, unita: ' KG ', esaurito: false },
        { quantita: 50, unita: 'kg', esaurito: true },
        { quantita: 3, unita: 'pz', esaurito: false },
        { quantita: null, unita: 'kg', esaurito: false },
        { quantita: 1, unita: null, esaurito: false },
      ]),
    ).toEqual({ giacenza: 2.3, lottiConteggiati: 2, lottiNonConfrontabili: 3, sottoScorta: true });
  });
  it('alla pari con il minimo non è sotto scorta', () => {
    expect(
      calcolaScorta(minimo, [
        { quantita: 9.9, unita: 'kg', esaurito: false },
        { quantita: 0.1, unita: 'kg', esaurito: false },
      ]).sottoScorta,
    ).toBe(false);
  });
  it('nessun lotto: giacenza zero, sotto scorta', () => {
    expect(calcolaScorta(minimo, [])).toEqual({
      giacenza: 0,
      lottiConteggiati: 0,
      lottiNonConfrontabili: 0,
      sottoScorta: true,
    });
  });
});

describe('schemi', () => {
  it('durata facoltativa, intera e positiva; nessun default', () => {
    expect(schemaDatiMateriaPrima.safeParse({ nome: 'Farina' }).data?.durataGiorni).toBe(undefined);
    expect(schemaDatiMateriaPrima.safeParse({ nome: 'F', durataGiorni: 0 }).success).toBe(false);
    expect(schemaDatiMateriaPrima.safeParse({ nome: 'F', durataGiorni: 1.5 }).success).toBe(false);
    expect(
      schemaMateriaPrima.parse({
        id: '0190f0f0-0000-7000-8000-000000000001',
        nome: 'F',
        categoria: null,
        unita: null,
        fornitori: [],
        attiva: true,
      }).durataGiorni,
    ).toBeNull();
  });
  it('minimo positivo con unità obbligatoria', () => {
    expect(schemaDatiScortaMinima.safeParse({ minimo: 0, unita: 'kg' }).success).toBe(false);
    expect(schemaDatiScortaMinima.safeParse({ minimo: 1, unita: ' ' }).success).toBe(false);
    expect(schemaDatiScortaMinima.safeParse({ minimo: 1.5, unita: 'kg' }).success).toBe(true);
  });
});

describe('lottoScaduto (collaudo M-04)', () => {
  it('scaduto dal giorno dopo la data indicata; senza data mai scaduto', () => {
    expect(lottoScaduto('2026-12-14', '2026-12-15')).toBe(true);
    expect(lottoScaduto('2020-01-01', '2026-12-15')).toBe(true);
    expect(lottoScaduto('2026-12-15', '2026-12-15')).toBe(false);
    expect(lottoScaduto('2026-12-16', '2026-12-15')).toBe(false);
    expect(lottoScaduto(null, '2026-12-15')).toBe(false);
  });
});
