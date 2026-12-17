import { describe, expect, it } from 'vitest';
import {
  descriviFuoriLimite,
  configurazioneCompleta,
  erroriLimiti,
  schemaFrequenza,
  schemaLimiti,
  valutaLimiti,
  type LimitiPunto,
} from './punti.js';
import type { CampoModello } from './registri.js';

const campi: CampoModello[] = [
  { chiave: 't', etichetta: 'T', tipo: 'numero', decimali: 1, obbligatorio: true },
  { chiave: 'integro', etichetta: 'I', tipo: 'si_no', obbligatorio: true },
  {
    chiave: 'esito',
    etichetta: 'E',
    tipo: 'scelta_singola',
    opzioni: ['A', 'B', 'C'],
    obbligatorio: false,
  },
  {
    chiave: 'voci',
    etichetta: 'V',
    tipo: 'scelta_multipla',
    opzioni: ['x', 'y', 'z'],
    obbligatorio: false,
  },
  { chiave: 'note', etichetta: 'N', tipo: 'testo', obbligatorio: false },
];
// Valori dei test: numeri qualsiasi, non limiti HACCP.
const limiti: LimitiPunto = {
  t: { min: 0, max: 4 },
  integro: { atteso: true },
  esito: { ammessi: ['A', 'B'] },
  voci: { ammessi: ['x', 'y'] },
};

describe('valutaLimiti (F-028)', () => {
  it.each([
    ['dentro', { t: 2, integro: true, esito: 'A', voci: ['x'] }, []],
    ['estremi inclusi', { t: 0, integro: true }, []],
    ['estremo superiore incluso', { t: 4, integro: true }, []],
    ['sopra il massimo', { t: 4.1, integro: true }, ['t']],
    ['sotto il minimo', { t: -0.1, integro: true }, ['t']],
    ['sì/no diverso dall’atteso', { t: 2, integro: false }, ['integro']],
    ['scelta non ammessa', { t: 2, integro: true, esito: 'C' }, ['esito']],
    ['una scelta multipla non ammessa', { t: 2, integro: true, voci: ['x', 'z'] }, ['voci']],
    ['più campi fuori', { t: 9, integro: false, esito: 'C' }, ['t', 'integro', 'esito']],
    ['valori assenti non valutati', { integro: true, esito: null }, []],
    ['tipo sbagliato è fuori limite', { t: '3', integro: true }, ['t']],
  ] as const)('%s', (_, valori, attesi) => {
    const r = valutaLimiti(campi, valori, limiti);
    expect(r.fuoriLimite).toEqual(attesi);
    expect(r.esito).toBe(attesi.length > 0 ? 'non_conforme' : 'conforme');
  });

  it('solo minimo o solo massimo', () => {
    expect(valutaLimiti(campi, { t: 100 }, { t: { min: 0 } }).esito).toBe('conforme');
    expect(valutaLimiti(campi, { t: -100 }, { t: { max: -18 } }).esito).toBe('conforme');
    expect(valutaLimiti(campi, { t: -17 }, { t: { max: -18 } }).fuoriLimite).toEqual(['t']);
  });

  it('F-274: senza valori confrontati con un limite l’esito è «senza limite»', () => {
    const senza = { esito: 'senza_limite', fuoriLimite: [] };
    expect(valutaLimiti(campi, { t: 1000, integro: false }, {})).toEqual(senza);
    // Il limite c'è ma su un campo facoltativo lasciato vuoto.
    expect(valutaLimiti(campi, { integro: true, t: null }, { t: { max: 4 } })).toEqual(senza);
    // Basta un valore confrontato.
    expect(valutaLimiti(campi, { integro: true, t: 3 }, { t: { max: 4 } }).esito).toBe('conforme');
  });
});

describe('limiti e configurazione', () => {
  it('limiti validati sul modello', () => {
    expect(erroriLimiti(campi, limiti)).toEqual([]);
    expect(
      erroriLimiti(campi, {
        inesistente: { min: 1 },
        integro: { min: 1 },
        note: { atteso: true },
        esito: { ammessi: ['Z'] },
      }),
    ).toEqual([
      'inesistente: campo inesistente nel modello',
      'integro: limite non adatto al campo',
      'note: limite non adatto al campo',
      'esito: limite non adatto al campo',
    ]);
  });

  it('schema dei limiti: min ≤ max, almeno un estremo', () => {
    expect(schemaLimiti.safeParse({ t: { min: 5, max: 1 } }).success).toBe(false);
    expect(schemaLimiti.safeParse({ t: {} }).success).toBe(false);
    expect(schemaLimiti.safeParse({ t: { min: 1, atteso: true } }).success).toBe(false);
  });

  it('configurata solo con frequenza e limiti dei campi numerici obbligatori', () => {
    const frequenza = { tipo: 'a_evento' } as const;
    expect(configurazioneCompleta(campi, limiti, null)).toBe(false);
    expect(configurazioneCompleta(campi, {}, frequenza)).toBe(false);
    expect(configurazioneCompleta(campi, { t: { max: 4 } }, frequenza)).toBe(true);
    const senzaNumeri = campi.filter((c) => c.tipo !== 'numero');
    expect(configurazioneCompleta(senzaNumeri, {}, frequenza)).toBe(true);
  });

  it('frequenza ricorrente: orari validi, giorni richiesti per settimanale/mensile', () => {
    const base = {
      tipo: 'ricorrente',
      periodo: 'giornaliera',
      orari: ['08:00', '16:30'],
      finestraMinuti: 120,
    };
    expect(schemaFrequenza.safeParse(base).success).toBe(true);
    expect(schemaFrequenza.safeParse({ ...base, orari: ['8:00'] }).success).toBe(false);
    expect(schemaFrequenza.safeParse({ ...base, orari: ['08:00', '08:00'] }).success).toBe(false);
    expect(schemaFrequenza.safeParse({ ...base, periodo: 'settimanale' }).success).toBe(false);
    expect(
      schemaFrequenza.safeParse({ ...base, periodo: 'settimanale', giorniSettimana: [1, 5] })
        .success,
    ).toBe(true);
    expect(
      schemaFrequenza.safeParse({ ...base, periodo: 'mensile', giorniMese: [1] }).success,
    ).toBe(true);
    expect(schemaFrequenza.safeParse({ ...base, finestraMinuti: 0 }).success).toBe(false);
  });
});

describe('descrizione dei valori fuori limite (F-052)', () => {
  it('valore, unità e limiti con la virgola', () => {
    // ESEMPIO – da definire dal consulente HACCP: limiti usati solo per provare il testo.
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
      { chiave: 'n', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    ];
    expect(
      descriviFuoriLimite(
        campi,
        { t: 6.5, ok: false, n: 'x' },
        { t: { min: 0, max: 4 }, ok: { atteso: true } },
        ['t', 'ok'],
      ),
    ).toBe('Temperatura: 6,5 °C (min 0 °C, max 4 °C)\nIntegro: no (atteso: sì)');
    expect(descriviFuoriLimite(campi, { t: 1 }, {}, [])).toBe('');
  });
});
