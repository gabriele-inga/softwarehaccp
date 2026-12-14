import { describe, expect, it } from 'vitest';
import {
  coordinateFlusso,
  planimetriaPubblica,
  schemaSalvaPlanimetria,
  type ElementoPlanimetria,
} from './planimetrie.js';

const attrezzatura = '11111111-1111-4111-8111-111111111111';
const punto = '22222222-2222-4222-8222-222222222222';
const base = {
  fileId: null,
  proporzione: 0.7,
  marcatori: [
    { id: 'a', tipo: 'attrezzatura', riferimentoId: attrezzatura, etichetta: null, x: 0.1, y: 0.2 },
    { id: 'n', tipo: 'nota', riferimentoId: null, etichetta: 'Lavaggio', x: 1, y: 0 },
  ],
  flussi: [
    {
      id: 'f',
      tipo: 'pulito',
      etichetta: null,
      punti: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    },
  ],
  note: null,
};

describe('planimetria: disegno salvato (F-226)', () => {
  it('accetta un disegno valido', () => {
    expect(schemaSalvaPlanimetria.safeParse(base).success).toBe(true);
  });

  it.each([
    ['coordinate fuori dalla pianta', { marcatori: [{ ...base.marcatori[1], x: -0.1 }] }],
    ['nota senza testo', { marcatori: [{ ...base.marcatori[1], etichetta: '' }] }],
    [
      'attrezzatura senza riferimento',
      { marcatori: [{ ...base.marcatori[0], riferimentoId: null }] },
    ],
    ['freccia con un solo punto', { flussi: [{ ...base.flussi[0], punti: [{ x: 0, y: 0 }] }] }],
    ['tipo di flusso sconosciuto', { flussi: [{ ...base.flussi[0], tipo: 'veloce' }] }],
    ['id ripetuti tra marcatori e flussi', { flussi: [{ ...base.flussi[0], id: 'a' }] }],
    ['proporzione fuori intervallo', { proporzione: 0 }],
  ])('rifiuta: %s', (_nome, modifica) => {
    expect(schemaSalvaPlanimetria.safeParse({ ...base, ...modifica }).success).toBe(false);
  });

  it('la forma pubblica usa i nomi attuali e scarta elementi non validi o non trovati', () => {
    const elementi = new Map<string, ElementoPlanimetria>([
      [attrezzatura, { tipo: 'attrezzatura', nome: 'Abbattitore', attivo: false }],
      [punto, { tipo: 'punto', nome: 'Cella', attivo: true }],
    ]);
    const p = planimetriaPubblica(
      {
        id: '33333333-3333-4333-8333-333333333333',
        localeId: '44444444-4444-4444-8444-444444444444',
        locale: 'Cucina',
        fileId: null,
        proporzione: 0.7,
        marcatori: [
          ...base.marcatori,
          // Punto indicato come attrezzatura: tipo diverso, scartato.
          { id: 'x', tipo: 'attrezzatura', riferimentoId: punto, etichetta: null, x: 0, y: 0 },
          { id: 'y', tipo: 'boh', x: 0, y: 0 },
        ],
        flussi: [...base.flussi, { id: 'g', tipo: 'pulito', punti: [] }],
        note: null,
        aggiornatoIl: new Date('2026-12-11T10:00:00Z'),
      },
      elementi,
    );
    expect(p.marcatori.map((m) => [m.id, m.etichetta, m.inattivo])).toEqual([
      ['a', 'Abbattitore', true],
      ['n', 'Lavaggio', false],
    ]);
    expect(p.flussi.map((f) => f.id)).toEqual(['f']);
    expect(p.aggiornatoIl).toBe('2026-12-11T10:00:00.000Z');
  });

  it('coordinate della freccia nel disegno (larghezza 1000, altezza secondo la proporzione)', () => {
    expect(
      coordinateFlusso(
        [
          { x: 0, y: 0 },
          { x: 0.5, y: 1 },
        ],
        0.5,
      ),
    ).toBe('0.0,0.0 500.0,500.0');
  });
});
