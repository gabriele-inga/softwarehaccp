import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  analizzaCsvRicette,
  analizzaCsvSchede,
  cellaSicura,
  chiaveNome,
  csvRicette,
  csvSchede,
  ERRORE_CODIFICA_CSV,
  leggiCsv,
  numeroCsv,
  scriviCsv,
} from './csv-ricette.js';

describe('CSV: lettura, scrittura e difesa dalle formule (F-312)', () => {
  it('virgolette, separatori, BOM, CRLF e celle formula', () => {
    expect(cellaSicura('=SOMMA(A1)')).toBe("'=SOMMA(A1)");
    expect(cellaSicura('@x')).toBe("'@x");
    // Testo che inizia già con l'apostrofo: se ne aggiunge un altro, la rilettura lo toglie.
    expect(cellaSicura("'=x")).toBe("''=x");
    expect(leggiCsv(scriviCsv(['a'], [["'=x"], ["'\tx"]])).slice(1)).toEqual([["'=x"], ["'\tx"]]);
    expect(cellaSicura('a;b "c"')).toBe('"a;b ""c"""');
    expect(cellaSicura(12.5)).toBe('12.5');
    const t = scriviCsv(['a', 'b'], [['=1+1', 'x;y']]);
    expect(t.startsWith('﻿a;b\r\n')).toBe(true);
    expect(leggiCsv(t)).toEqual([
      ['a', 'b'],
      ['=1+1', 'x;y'],
    ]);
    expect(leggiCsv('a,b\n1,"2,5"\n\n')).toEqual([
      ['a', 'b'],
      ['1', '2,5'],
    ]);
  });

  it('proprietà: ciò che si scrive si rilegge uguale', () => {
    const testo = fc.string({ maxLength: 20 }).map((s) => s.trim());
    fc.assert(
      fc.property(
        fc.array(fc.array(testo, { minLength: 2, maxLength: 2 }), { maxLength: 5 }),
        (r) => {
          const righe = r.filter((x) => x.some((c) => c !== ''));
          const letto = leggiCsv(scriviCsv(['x', 'y'], righe)).slice(1);
          // La cella con l'apostrofo di difesa si rilegge senza; il resto identico (spazi tolti).
          expect(letto).toEqual(righe.map((x) => x.map((c) => c.trim())));
        },
      ),
    );
  });

  it('numeri con la virgola o il punto', () => {
    expect(numeroCsv('1.234,5')).toBe(1234.5);
    expect(numeroCsv('12.5')).toBe(12.5);
    expect(numeroCsv('')).toBeNull();
    expect(numeroCsv('-1')).toBeNaN();
    expect(numeroCsv('abc')).toBeNaN();
  });
});

describe('schede delle materie prime in CSV', () => {
  it('export e reimport: stessi dati, esistenti per nome', () => {
    const csv = csvSchede([
      {
        nome: 'Farina 00',
        allergeni: ['glutine'],
        tracce: ['soia'],
        riferimentoNutrienti: '100g',
        nutrienti: { energia_kj: 1450, sale: 0.01 },
        costoAcquisto: 0.9,
        costoUnita: 'kg',
        pesoUnitarioG: null,
        densitaGMl: null,
      },
      {
        nome: 'Acqua',
        allergeni: [],
        tracce: null,
        riferimentoNutrienti: '100ml',
        nutrienti: {},
        costoAcquisto: null,
        costoUnita: null,
        pesoUnitarioG: null,
        densitaGMl: 1,
      },
    ]);
    expect(csv).toContain('Farina 00;glutine;soia;100g;1450;');
    const a = analizzaCsvSchede(csv, new Set([chiaveNome('farina 00')]));
    expect(a.errori).toEqual([]);
    expect(a.righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Farina 00', 'esistente', []],
      [3, 'Acqua', 'nuova', []],
    ]);
    expect(a.righe[0]?.dati).toMatchObject({
      allergeni: ['glutine'],
      tracce: ['soia'],
      nutrienti: { energia_kj: 1450, sale: 0.01 },
      costoAcquisto: 0.9,
      costoUnita: 'kg',
    });
    expect(a.righe[1]?.dati).toMatchObject({ allergeni: [], tracce: null, densitaGMl: 1 });
  });

  it('errori per riga e colonne assenti che non cambiano nulla', () => {
    const a = analizzaCsvSchede(
      'nome;allergeni;tracce;costo_acquisto\n' +
        'Burro;latte;latte;\n' +
        ';;;\n' +
        'Uova;uova,arachidi_x;;2\n' +
        'burro;;;abc\n',
      new Set(),
    );
    expect(a.righe.map((r) => r.errori)).toEqual([
      ['tracce già tra gli allergeni (latte)'],
      [
        'allergeni: codici non riconosciuti (arachidi_x)',
        'costo d’acquisto e unità vanno indicati insieme',
      ],
      ['nome ripetuto nel file', 'costo_acquisto: numero non valido'],
    ]);
    // Riga vuota ignorata: la numerazione segue il file.
    expect(a.righe.map((r) => r.riga)).toEqual([2, 3, 4]);
    expect(Object.keys(analizzaCsvSchede('nome\nSale\n', new Set()).righe[0]?.dati ?? {})).toEqual(
      [],
    );
    expect(analizzaCsvSchede('allergeni\nlatte\n', new Set()).errori).toEqual([
      'Manca la colonna «nome»',
    ]);
  });
});

describe('ricette in CSV', () => {
  it('composizione per righe, semilavorati anche dopo, ingredienti ignoti', () => {
    const csv = csvRicette([
      {
        nome: 'Pizza',
        tipo: 'prodotto',
        resaPercentuale: 90,
        pesoPorzioneG: null,
        porzioniPerRicetta: null,
        righe: [
          { ingrediente: 'Impasto', quantita: 250, unita: 'g' },
          { ingrediente: 'Mozzarella', quantita: 125, unita: 'g' },
        ],
      },
      {
        nome: 'Impasto',
        tipo: 'semilavorato',
        resaPercentuale: null,
        pesoPorzioneG: null,
        porzioniPerRicetta: null,
        righe: [{ ingrediente: 'Farina', quantita: 1, unita: 'kg' }],
      },
    ]);
    const materie = new Set(['mozzarella', 'farina'].map(chiaveNome));
    const a = analizzaCsvRicette(csv, materie, new Set());
    expect(a.ricette.map((r) => [r.nome, r.tipo, r.stato, r.errori])).toEqual([
      ['Pizza', 'prodotto', 'nuova', []],
      ['Impasto', 'semilavorato', 'nuova', []],
    ]);
    expect(a.ricette[0]?.righe).toEqual([
      { ingrediente: 'Impasto', tipoIngrediente: 'ricetta', quantita: 250, unita: 'g' },
      { ingrediente: 'Mozzarella', tipoIngrediente: 'materia', quantita: 125, unita: 'g' },
    ]);
    expect(a.ricette[0]?.resaPercentuale).toBe(90);

    const errata = analizzaCsvRicette(
      'ricetta;tipo;ingrediente;quantita;unita\nTorta;dolce;Zucchero;0;tazze\nTorta;;Torta;1;g\n',
      materie,
      new Set(),
    );
    expect(errata.ricette[0]?.errori).toEqual([
      'tipo: usare prodotto o semilavorato',
      'riga 2: quantità non valida',
      'riga 2: unità (usare g, kg, ml, l, pz)',
      '«Torta» usa sé stessa',
    ]);
  });

  it('F-314: file non UTF-8 rifiutato con un messaggio chiaro', () => {
    // «Città» in Windows-1252 letto come UTF-8.
    const testo = new TextDecoder('utf-8').decode(
      new Uint8Array([0x6e, 0x6f, 0x6d, 0x65, 0x0a, 0x43, 0x69, 0x74, 0x74, 0xe0]),
    );
    expect(analizzaCsvSchede(testo, new Set()).errori).toEqual([ERRORE_CODIFICA_CSV]);
    expect(analizzaCsvRicette(`ricetta\n${testo}`, new Set(), new Set()).errori).toEqual([
      ERRORE_CODIFICA_CSV,
    ]);
  });
});

describe('F-299 (collaudo B-33): a capo dentro la cella del nome', () => {
  it('diventa uno spazio nel nome della scheda, della ricetta e dell’ingrediente', () => {
    const schede = analizzaCsvSchede(
      'nome\r\n"Riga\r\nspezzata"\r\n" Due\n\nrighe\n"\r\n',
      new Set(),
    );
    expect(schede.righe.map((r) => r.nome)).toEqual(['Riga spezzata', 'Due righe']);
    const materie = new Set([chiaveNome('Farina 00')]);
    const ricette = analizzaCsvRicette(
      'ricetta;ingrediente;quantita;unita\r\n"Pane\r\ncasereccio";"Farina\n00";1;kg\r\n',
      materie,
      new Set(),
    );
    expect(ricette.errori).toEqual([]);
    expect(
      ricette.ricette.map((r) => [r.nome, r.errori, r.righe.map((x) => x.ingrediente)]),
    ).toEqual([['Pane casereccio', [], ['Farina 00']]]);
  });
});
