import { describe, expect, it } from 'vitest';
import {
  abbattimentoDaValori,
  campiEtichettaInterna,
  schemaRichiestaEtichettaInterna,
  scadenzaInterna,
  TRATTAMENTI_PARASSITI,
} from './etichette-interne.js';

describe('etichette interne (F-103)', () => {
  it('somma la durata al giorno di preparazione, anche a cavallo di mese e anno', () => {
    expect(scadenzaInterna('2026-12-11', 3)).toBe('2026-12-14');
    expect(scadenzaInterna('2026-12-30', 5)).toBe('2027-01-04');
    expect(scadenzaInterna('2028-02-28', 1)).toBe('2028-02-29');
    expect(scadenzaInterna('2026-12-11', 0)).toBe('2026-12-11');
  });

  it('senza durata configurata la data resta vuota', () => {
    expect(scadenzaInterna('2026-12-11', null)).toBeNull();
  });

  it('accetta da 1 a 100 copie e una data valida', () => {
    expect(schemaRichiestaEtichettaInterna.safeParse({ copie: 0 }).success).toBe(false);
    expect(schemaRichiestaEtichettaInterna.safeParse({ copie: 101 }).success).toBe(false);
    expect(
      schemaRichiestaEtichettaInterna.safeParse({ copie: 2, scadenza: '2026-13-01' }).success,
    ).toBe(false);
    expect(
      schemaRichiestaEtichettaInterna.safeParse({ copie: 2, scadenza: null, conservazione: null })
        .success,
    ).toBe(true);
  });

  it('F-144: campi facoltativi in ordine di stampa; senza impostazioni tutti', () => {
    expect(campiEtichettaInterna(null)).toEqual([
      'conservazione',
      'allergeni',
      'operatore',
      'lottiOrigine',
      'abbattimento',
    ]);
    expect(campiEtichettaInterna(['abbattimento', 'allergeni', 'x'])).toEqual([
      'allergeni',
      'abbattimento',
    ]);
    expect(campiEtichettaInterna([])).toEqual([]);
  });

  it('F-144: dati della registrazione di abbattimento (F-147), campi mancanti nulli', () => {
    expect(
      abbattimentoDaValori('r', {
        prodotto: ' Salmone ',
        lotto: '',
        inizio: '2026-12-10T10:00:00.000Z',
        fine: '2026-12-11T10:00:00.000Z',
        temperatura_finale: -21.5,
        esito: 'Completato',
      }),
    ).toEqual({
      registrazioneId: 'r',
      prodotto: 'Salmone',
      lotto: null,
      inizio: '2026-12-10T10:00:00.000Z',
      fine: '2026-12-11T10:00:00.000Z',
      temperaturaFinale: -21.5,
      esito: 'Completato',
    });
    expect(abbattimentoDaValori('r', { temperatura_finale: '3' }).temperaturaFinale).toBeNull();
  });

  it('F-144: trattamenti di legge contro i parassiti (Reg. 853/2004)', () => {
    expect(TRATTAMENTI_PARASSITI.map((t) => [t.temperaturaC, t.durataMinuti])).toEqual([
      [-20, 1440],
      [-35, 900],
      [60, 1],
    ]);
  });
});
