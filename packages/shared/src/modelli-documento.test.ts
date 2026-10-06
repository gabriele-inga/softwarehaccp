import { describe, expect, it } from 'vitest';
import {
  MODELLI_DOCUMENTO_PIATTAFORMA,
  schemaDatiModelloDocumento,
  validaValoriDocumento,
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

describe('valori compilati (F-166)', () => {
  const sezioni = [
    {
      titolo: 'S',
      testo: null,
      campi: [
        { id: 'nome', etichetta: 'Nome', tipo: 'testo' as const, obbligatorio: true },
        { id: 'quando', etichetta: 'Data', tipo: 'data' as const, obbligatorio: false },
        { id: 'qta', etichetta: 'Quantità', tipo: 'numero' as const, obbligatorio: false },
        { id: 'ok', etichetta: 'Ok', tipo: 'si_no' as const, obbligatorio: false },
        {
          id: 'tipo',
          etichetta: 'Tipo',
          tipo: 'scelta' as const,
          obbligatorio: false,
          opzioni: ['A', 'B'],
        },
        {
          id: 'tab',
          etichetta: 'Tabella',
          tipo: 'tabella' as const,
          obbligatorio: true,
          colonne: ['X', 'Y'],
        },
      ],
    },
  ];

  it('normalizza: testo senza spazi, righe vuote tolte, celle mancanti completate', () => {
    const r = validaValoriDocumento(sezioni, {
      nome: '  Ragù ',
      quando: '2026-10-06',
      qta: 3.5,
      ok: false,
      tipo: 'B',
      tab: [['a'], ['', ''], ['b', 'c']],
    });
    expect(r.errori).toEqual({});
    expect(r.valori).toEqual({
      nome: 'Ragù',
      quando: '2026-10-06',
      qta: 3.5,
      ok: false,
      tipo: 'B',
      tab: [
        ['a', ''],
        ['b', 'c'],
      ],
    });
  });

  it('obbligatori mancanti e valori di tipo sbagliato', () => {
    const r = validaValoriDocumento(sezioni, {
      nome: ' ',
      quando: '06/10/2026',
      qta: 'tre',
      ok: 'sì',
      tipo: 'C',
      tab: [['', '']],
    });
    expect(Object.keys(r.errori).sort()).toEqual(['nome', 'ok', 'qta', 'quando', 'tab', 'tipo']);
  });
});
