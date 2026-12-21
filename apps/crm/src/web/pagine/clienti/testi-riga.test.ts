import { describe, expect, it } from 'vitest';
import { calcolaIndicatore, type DatiIndicatore } from '../../../server/utilizzo/indicatore.js';
import {
  doveEPartitaIva,
  fineProva,
  giorniTra,
  motivoIndicatore,
  prossimoPromemoria,
  ultimoAccesso,
} from './testi-riga.js';

const OGGI = '2026-12-21';

describe('testi di una riga', () => {
  it('conta giorni di calendario anche a cavallo del cambio dell’ora', () => {
    expect(giorniTra('2026-03-28', '2026-03-30')).toBe(2);
    expect(giorniTra('2026-10-24', '2026-10-26')).toBe(2);
    expect(giorniTra('2026-12-31', '2027-01-01')).toBe(1);
  });

  it.each([
    [null, 'mai'],
    ['2026-12-21', 'oggi'],
    ['2026-12-20', 'ieri'],
    ['2026-12-09', '09/12/2026 (12\u00a0giorni\u00a0fa)'],
  ])('ultimo accesso %s → %s', (data, atteso) => {
    expect(ultimoAccesso(data, OGGI)).toBe(atteso);
  });

  it.each([
    ['2026-12-19', 'Scaduta da 2 giorni (19/12/2026)', true],
    ['2026-12-20', 'Scaduta da 1 giorno (20/12/2026)', true],
    ['2026-12-21', 'Scade oggi', true],
    ['2026-12-22', 'Scade domani', true],
    ['2026-12-24', 'Scade tra 3 giorni (24/12/2026)', false],
    [null, 'Fine prova non impostata', false],
  ])('fine prova %s → %s', (data, testo, urgente) => {
    expect(fineProva({ stato: 'prova', fineProva: data }, OGGI)).toEqual({ testo, urgente });
  });

  it('la fine della prova non riguarda chi non è in prova', () => {
    expect(fineProva({ stato: 'attivo', fineProva: '2026-12-01' }, OGGI)).toBeNull();
  });

  it.each([
    ['2026-11-30', 'Promemoria scaduto da 21 giorni (30/11/2026)', true],
    ['2026-12-20', 'Promemoria scaduto da 1 giorno (20/12/2026)', true],
    ['2026-12-21', 'Promemoria per oggi', false],
    ['2026-12-22', 'Promemoria per domani', false],
    ['2027-01-04', 'Promemoria per il 04/01/2027', false],
  ])('promemoria %s → %s', (data, testo, scaduto) => {
    expect(prossimoPromemoria(data, OGGI)).toEqual({ testo, scaduto });
  });

  it('senza promemoria aperti non dice niente', () => {
    expect(prossimoPromemoria(null, OGGI)).toBeNull();
  });

  // I numeri li dà la funzione vera del servizio: se cambia una regola, qui si vede.
  const BASE: DatiIndicatore = {
    stato: 'attivo',
    oggi: OGGI,
    iscrittaIl: '2026-01-10',
    ultimoAccesso: OGGI,
    operazioni7: 5,
    operazioni30: 9,
    passi: 4,
  };
  it.each<[Partial<DatiIndicatore>, string]>([
    [{ stato: 'sospeso' }, 'Azienda sospesa'],
    [{ stato: 'disdetto' }, 'Azienda disdetta'],
    [
      { ultimoAccesso: null, iscrittaIl: '2026-12-10' },
      'Nessun accesso dall’iscrizione, 11 giorni fa',
    ],
    [{ ultimoAccesso: '2026-12-01' }, 'Nessun accesso da 20 giorni'],
    [{ operazioni7: 0, operazioni30: 0 }, 'Nessuna operazione negli ultimi 30 giorni'],
    [{ ultimoAccesso: '2026-12-12' }, 'Nessun accesso da 9 giorni'],
    [{ operazioni7: 0 }, 'Nessuna operazione negli ultimi 7 giorni'],
    [{ iscrittaIl: '2026-12-10', passi: 2 }, 'Avvio incompleto: 2 di 4 passi'],
    [{}, 'Ultimo accesso oggi, 5 operazioni in 7 giorni'],
    [
      { ultimoAccesso: '2026-12-20', operazioni7: 1 },
      'Ultimo accesso ieri, 1 operazione in 7 giorni',
    ],
    [{ ultimoAccesso: '2026-12-18' }, 'Ultimo accesso 3 giorni fa, 5 operazioni in 7 giorni'],
  ])('motivo per %j', (campi, atteso) => {
    const dati = { ...BASE, ...campi };
    const { regola, numeri } = calcolaIndicatore(dati);
    expect(
      motivoIndicatore({ stato: dati.stato, indicatoreRegola: regola, indicatoreNumeri: numeri }),
    ).toBe(atteso);
  });

  it('senza i numeri attesi non inventa niente', () => {
    const a = { stato: 'attivo', indicatoreNumeri: {} } as const;
    for (const indicatoreRegola of [null, 1, 2, 4, 6, 7, 99]) {
      expect(motivoIndicatore({ ...a, indicatoreRegola })).toBeNull();
    }
  });

  it('dice dove sta l’azienda senza lasciare separatori vuoti', () => {
    expect(doveEPartitaIva({ comuni: ['Uno'], sediAttive: 1, piva: '123' })).toBe(
      'Uno · P.\u00a0IVA\u00a0123',
    );
    expect(doveEPartitaIva({ comuni: ['Uno', 'Due', 'Tre'], sediAttive: 4, piva: null })).toBe(
      'Uno e altri 2 comuni · 4 sedi',
    );
    expect(doveEPartitaIva({ comuni: [], sediAttive: 0, piva: null })).toBe('nessuna sede');
  });
});
