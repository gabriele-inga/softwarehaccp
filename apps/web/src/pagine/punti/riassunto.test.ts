/** F-270: limiti e frequenza dei punti in una riga, per l'elenco. */
import type { CampoModello } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { i18next } from '../../i18n/index.js';
import { riassuntoFrequenza, riassuntoLimiti } from './riassunto.js';

const t = i18next.getFixedT('it', 'punti');
const campi: CampoModello[] = [
  { chiave: 'temp', etichetta: 'Temperatura', tipo: 'numero', obbligatorio: true, unita: '°C' },
  { chiave: 'pulito', etichetta: 'Pulito', tipo: 'si_no', obbligatorio: true },
  {
    chiave: 'esito',
    etichetta: 'Esito',
    tipo: 'scelta_singola',
    obbligatorio: true,
    opzioni: ['Buono', 'Scarso'],
  },
];

describe('riassuntoLimiti', () => {
  // ESEMPIO – valori dimostrativi.
  it('un testo per campo con limite, con la virgola; gli altri campi non compaiono', () => {
    expect(riassuntoLimiti(t, campi, { temp: { min: 0, max: 4.5 } })).toEqual([
      'Temperatura: da 0 a 4,5 °C',
    ]);
    expect(
      riassuntoLimiti(t, campi, {
        temp: { max: 4 },
        pulito: { atteso: true },
        esito: { ammessi: ['Buono'] },
      }),
    ).toEqual(['Temperatura: max 4 °C', 'Pulito: Sì', 'Esito: Buono']);
    expect(riassuntoLimiti(t, campi, { temp: { min: 63 } })).toEqual(['Temperatura: min 63 °C']);
    expect(riassuntoLimiti(t, undefined, { temp: { min: 63 } })).toEqual([]);
  });
});

describe('riassuntoFrequenza', () => {
  it('a evento, ogni giorno, giorni della settimana e del mese; `null` se manca', () => {
    expect(riassuntoFrequenza(t, null)).toBeNull();
    expect(riassuntoFrequenza(t, { tipo: 'a_evento' })).toBe('A evento');
    const base = { tipo: 'ricorrente' as const, orari: ['08:00', '16:00'], finestraMinuti: 60 };
    expect(riassuntoFrequenza(t, { ...base, periodo: 'giornaliera' })).toBe(
      'Ogni giorno · 08:00, 16:00',
    );
    expect(
      riassuntoFrequenza(t, { ...base, periodo: 'settimanale', giorniSettimana: [1, 4] }),
    ).toBe('Lun, Gio · 08:00, 16:00');
    expect(riassuntoFrequenza(t, { ...base, periodo: 'mensile', giorniMese: [1, 15] })).toBe(
      'Giorni 1, 15 del mese · 08:00, 16:00',
    );
  });
});
