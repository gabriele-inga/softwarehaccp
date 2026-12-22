/** Logica del form di compilazione (F-033): tastierino, normalizzazione, valori, mancanti. */
import type { CampoModello } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import {
  formattaDurata,
  digita,
  dimensioniRidotte,
  mancanti,
  erroriNumeri,
  numeroDaTesto,
  partiLimite,
  statoDaValori,
  valoreLeggibile,
  valoriDaStato,
  type Tasto,
} from './modulo-compila.js';

const sequenza = (tasti: Tasto[], decimali = 1) =>
  tasti.reduce((t, k) => digita(t, k, decimali), '');

describe('tastierino', () => {
  it('cifre, virgola, segno e cancellazione', () => {
    expect(sequenza(['3', ',', '5'])).toBe('3,5');
    expect(sequenza([',', '5'])).toBe('0,5');
    expect(sequenza(['1', '8', '±'])).toBe('-18');
    expect(sequenza(['1', '8', '±', '±'])).toBe('18');
    expect(sequenza(['4', ',', '2', '⌫', '⌫'])).toBe('4');
  });
  it('rispetta i decimali del campo e ignora virgole ripetute e zeri iniziali', () => {
    expect(sequenza(['3', ',', '5', '5'])).toBe('3,5');
    expect(sequenza(['3', ',', ','])).toBe('3,');
    expect(sequenza(['3', ','], 0)).toBe('3');
    expect(sequenza(['0', '7'])).toBe('7');
    expect(sequenza(['1', '2', '3', '4', '5', '6', '7'])).toBe('123456');
  });
  it('numero letto all’italiana (F-400)', () => {
    expect(numeroDaTesto('3,5')).toBe(3.5);
    expect(numeroDaTesto('3.5')).toBe(3.5);
    expect(numeroDaTesto('-18')).toBe(-18);
    // «4,» non è più «Campo obbligatorio»: vale 4.
    expect(numeroDaTesto('3,')).toBe(3);
    expect(numeroDaTesto('-')).toBeNull();
    expect(numeroDaTesto('1e3')).toBeNull();
    expect(numeroDaTesto('')).toBeNull();
    expect(numeroDaTesto('4,123456', 1)).toBeNull();
  });
  it('testo non valido: il motivo, non un carattere scartato in silenzio', () => {
    const c: CampoModello[] = [
      { chiave: 't', etichetta: 'T', tipo: 'numero', decimali: 1, obbligatorio: true },
      { chiave: 'n', etichetta: 'N', tipo: 'testo', obbligatorio: false },
    ];
    expect(erroriNumeri(c, { t: '1e3', n: '1e3' })).toEqual({
      t: { ok: false, errore: 'esponente' },
    });
    expect(erroriNumeri(c, { t: '4,123456' })).toEqual({
      t: { ok: false, errore: 'decimali', decimali: 1 },
    });
    expect(erroriNumeri(c, { t: '-' })).toEqual({ t: { ok: false, errore: 'incompleto' } });
    expect(erroriNumeri(c, { t: '4,' })).toEqual({});
  });
});

const campi: CampoModello[] = [
  {
    chiave: 't',
    etichetta: 'Temperatura',
    tipo: 'numero',
    unita: '°C',
    decimali: 1,
    obbligatorio: true,
  },
  { chiave: 'ok', etichetta: 'Integro', tipo: 'si_no', obbligatorio: true },
  {
    chiave: 'm',
    etichetta: 'Multi',
    tipo: 'scelta_multipla',
    opzioni: ['a', 'b'],
    obbligatorio: false,
  },
  { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
  { chiave: 'foto', etichetta: 'Foto', tipo: 'foto', obbligatorio: false },
];

describe('valori e campi mancanti', () => {
  it('converte lo stato nei valori da inviare, omettendo vuoti e campi non supportati', () => {
    expect(valoriDaStato(campi, { t: '3,5', ok: false, m: [], note: '  ', foto: 'x' })).toEqual({
      t: 3.5,
      ok: false,
    });
    // F-400: «3,» vale 3; un testo che non è un numero («-») resta fuori dai valori.
    expect(valoriDaStato(campi, { t: '3,', m: ['a'], note: ' ciao ' })).toEqual({
      t: 3,
      m: ['a'],
      note: 'ciao',
    });
    expect(valoriDaStato(campi, { t: '-', m: ['a'] })).toEqual({ m: ['a'] });
  });
  it('segnala gli obbligatori mancanti', () => {
    expect(mancanti(campi, {})).toEqual(['t', 'ok']);
    expect(mancanti(campi, { t: 1, ok: true })).toEqual([]);
  });
  it('descrive i limiti con la virgola e l’unità', () => {
    // ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
    expect(partiLimite(campi[0] as CampoModello, { min: 0, max: 4.5 })).toEqual([
      { tipo: 'minimo', valore: '0 °C' },
      { tipo: 'massimo', valore: '4,5 °C' },
    ]);
    expect(partiLimite(campi[1] as CampoModello, { atteso: true })).toEqual([
      { tipo: 'atteso', valore: 'si' },
    ]);
    expect(partiLimite(campi[1] as CampoModello, undefined)).toEqual([]);
  });

  it('foto (F-034): ridimensionamento proporzionale e valori', () => {
    expect(dimensioniRidotte(4000, 3000)).toEqual({ larghezza: 1600, altezza: 1200 });
    expect(dimensioniRidotte(3000, 4000)).toEqual({ larghezza: 1200, altezza: 1600 });
    expect(dimensioniRidotte(800, 600)).toEqual({ larghezza: 800, altezza: 600 });
    expect(valoriDaStato(campi, { t: '3', ok: true, foto: ['x'] })).toEqual({
      t: 3,
      ok: true,
      foto: ['x'],
    });
    expect(valoriDaStato(campi, { t: '3', ok: true, foto: [] })).toEqual({ t: 3, ok: true });
  });
});

describe('campo fornitore (F-038)', () => {
  const campo: CampoModello = {
    chiave: 'fornitore',
    etichetta: 'Fornitore',
    tipo: 'fornitore',
    obbligatorio: true,
  };
  const ID = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
  it('stato = id; valori = {id, nome} con il nome dal server; lettura del nome salvato', () => {
    expect(valoriDaStato([campo], { fornitore: ID })).toEqual({ fornitore: { id: ID, nome: '' } });
    expect(valoriDaStato([campo], { fornitore: '' })).toEqual({});
    expect(statoDaValori([campo], { fornitore: { id: ID, nome: 'Latteria' } })).toEqual({
      fornitore: ID,
    });
    expect(valoreLeggibile(campo, { id: ID, nome: 'Latteria' })).toEqual({ testo: 'Latteria' });
  });
});

describe('campo lotto (F-223)', () => {
  const campo: CampoModello = {
    chiave: 'lotto_origine',
    etichetta: 'Lotto o preparazione',
    tipo: 'lotto',
    obbligatorio: false,
  };
  const ID = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
  it('stato = "origine:id"; valori con codice e nome dal server; lettura del valore salvato', () => {
    expect(valoriDaStato([campo], { lotto_origine: `preparazione:${ID}` })).toEqual({
      lotto_origine: { id: ID, origine: 'preparazione', codice: '', nome: '' },
    });
    expect(valoriDaStato([campo], { lotto_origine: '' })).toEqual({});
    expect(valoriDaStato([campo], { lotto_origine: `ricetta:${ID}` })).toEqual({});
    const salvato = { id: ID, origine: 'lotto', codice: 'L1', nome: 'Salmone' };
    expect(statoDaValori([campo], { lotto_origine: salvato })).toEqual({
      lotto_origine: `lotto:${ID}`,
    });
    expect(valoreLeggibile(campo, salvato)).toEqual({
      lotto: { origine: 'lotto', codice: 'L1', nome: 'Salmone' },
    });
    expect(valoreLeggibile(campo, 'L1')).toBeNull();
  });
});

describe('orari e durata (F-045)', () => {
  const campi: CampoModello[] = [
    { chiave: 'inizio', etichetta: 'Inizio', tipo: 'ora', obbligatorio: true },
    { chiave: 'fine', etichetta: 'Fine', tipo: 'ora', obbligatorio: true },
    {
      chiave: 'durata',
      etichetta: 'Durata',
      tipo: 'durata',
      da: 'inizio',
      a: 'fine',
      obbligatorio: true,
    },
  ];

  it('la durata non si invia e non manca mai: mancano gli orari', () => {
    const valori = valoriDaStato(campi, { inizio: '10:00', durata: '5' });
    expect(valori).toEqual({ inizio: '10:00' });
    expect(mancanti(campi, valori)).toEqual(['fine']);
  });

  it('durata leggibile e limite in minuti', () => {
    expect(formattaDurata(45)).toBe('45 min');
    expect(formattaDurata(120)).toBe('2 h');
    expect(formattaDurata(150)).toBe('2 h 30 min');
    expect(valoreLeggibile(campi[2] as CampoModello, 150)).toEqual({ testo: '2 h 30 min' });
    expect(partiLimite(campi[2] as CampoModello, { max: 120 })).toEqual([
      { tipo: 'massimo', valore: '120 min' },
    ]);
  });
});
