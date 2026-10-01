import { describe, expect, it } from 'vitest';
import { bozzaDaCampo, bozzaVuota, campiDaBozza, chiaveDaEtichetta } from './modulo-modello.js';

describe('editor dei modelli (F-027)', () => {
  it('chiave dall’etichetta: senza accenti, con una lettera all’inizio, unica', () => {
    expect(chiaveDaEtichetta('Temperatura all’arrivo (°C)', new Set())).toBe(
      'temperatura_all_arrivo_c',
    );
    expect(chiaveDaEtichetta('Pulizia è stata fatta?', new Set())).toBe('pulizia_e_stata_fatta');
    expect(chiaveDaEtichetta('2° controllo', new Set())).toBe('controllo');
    expect(chiaveDaEtichetta('Note', new Set(['note']))).toBe('note_2');
    expect(chiaveDaEtichetta('???', new Set())).toBe('campo');
  });

  it('campi dalla bozza: numero con unità, scelte una per riga, chiavi esistenti stabili', () => {
    const esito = campiDaBozza([
      {
        ...bozzaVuota(),
        chiave: 'temp',
        etichetta: 'Temperatura del cuore',
        tipo: 'numero',
        unita: '°C',
        decimali: '1',
      },
      {
        ...bozzaVuota(),
        etichetta: 'Esito',
        tipo: 'scelta_singola',
        opzioni: 'Buono\n\nDa rifare\n',
      },
      { ...bozzaVuota(), etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ]);
    expect(esito).toEqual({
      ok: true,
      campi: [
        {
          chiave: 'temp',
          etichetta: 'Temperatura del cuore',
          tipo: 'numero',
          obbligatorio: true,
          unita: '°C',
          decimali: 1,
        },
        {
          chiave: 'esito',
          etichetta: 'Esito',
          tipo: 'scelta_singola',
          obbligatorio: true,
          opzioni: ['Buono', 'Da rifare'],
        },
        { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
      ],
    });
    expect(
      bozzaDaCampo({
        chiave: 'x',
        etichetta: 'X',
        tipo: 'scelta_multipla',
        obbligatorio: false,
        opzioni: ['A', 'B'],
      }).opzioni,
    ).toBe('A\nB');
  });

  it('errori: nessun campo, etichetta vuota, scelte con meno di 2 opzioni', () => {
    expect(campiDaBozza([]).ok).toBe(false);
    const e = campiDaBozza([
      { ...bozzaVuota(), etichetta: 'Esito', tipo: 'scelta_singola', opzioni: 'Solo una' },
    ]);
    expect(e).toEqual({ ok: false, errori: ['Servono almeno 2 opzioni'] });
    expect(campiDaBozza([{ ...bozzaVuota(), etichetta: '  ' }]).ok).toBe(false);
  });

  it('la durata calcolata di un template si conserva modificando il modello (F-045)', () => {
    const campi = [
      { chiave: 'ora_inizio', etichetta: 'Inizio', tipo: 'ora', obbligatorio: true },
      { chiave: 'ora_fine', etichetta: 'Fine', tipo: 'ora', obbligatorio: true },
      {
        chiave: 'durata',
        etichetta: 'Durata',
        tipo: 'durata',
        da: 'ora_inizio',
        a: 'ora_fine',
        obbligatorio: false,
      },
    ] as const;
    const bozze = campi.map((c) => bozzaDaCampo(c));
    expect(campiDaBozza(bozze)).toEqual({ ok: true, campi });
    // Senza uno dei due orari la durata non è valida.
    const esito = campiDaBozza([bozze[0], bozze[2]].filter((b) => b !== undefined));
    expect(esito.ok).toBe(false);
  });
});
