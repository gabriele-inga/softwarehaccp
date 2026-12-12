import { describe, expect, it } from 'vitest';
import { schemaEsitoGiacenza, schemaImpostazioniGiacenze, statoGiacenza } from './giacenze.js';

describe('F-146: stato della scadenza di una giacenza (Europe/Rome)', () => {
  it('conta il giorno nel fuso di Roma, non in UTC', () => {
    // 23:30 UTC dell'11 dicembre = 00:30 del 12 a Roma (ora solare, UTC+1).
    const notte = new Date('2026-12-11T23:30:00Z');
    expect(statoGiacenza('2026-12-11', null, notte)).toBe('scaduto');
    expect(statoGiacenza('2026-12-12', null, notte)).toBe('valido');
    // 21:30 UTC del 12 luglio = 23:30 del 12 a Roma (ora legale, UTC+2): ancora valida.
    expect(statoGiacenza('2026-07-12', null, new Date('2026-07-12T21:30:00Z'))).toBe('valido');
    expect(statoGiacenza('2026-07-12', null, new Date('2026-07-12T22:30:00Z'))).toBe('scaduto');
  });

  it('«in scadenza» solo con un anticipo configurato, bordo compreso', () => {
    const adesso = new Date('2026-12-11T09:00:00Z');
    // ESEMPIO – valore dimostrativo: anticipo di 1 giorno, solo per provare il calcolo.
    expect(statoGiacenza('2026-12-12', 1, adesso)).toBe('in_scadenza');
    expect(statoGiacenza('2026-12-11', 1, adesso)).toBe('in_scadenza');
    expect(statoGiacenza('2026-12-13', 1, adesso)).toBe('valido');
    expect(statoGiacenza('2026-12-11', 0, adesso)).toBe('in_scadenza');
    expect(statoGiacenza('2026-12-12', null, adesso)).toBe('valido');
  });

  it('senza scadenza stampata nessuno stato inventato', () => {
    expect(statoGiacenza(null, 3, new Date())).toBe('nessuna');
  });

  it('cambio dell’ora legale: si contano i giorni di calendario', () => {
    // 25 ottobre 2026: fine dell'ora legale; alle 23:30 UTC a Roma è già il 26.
    expect(statoGiacenza('2026-10-26', 0, new Date('2026-10-25T23:30:00Z'))).toBe('in_scadenza');
    expect(statoGiacenza('2026-10-25', 0, new Date('2026-10-25T23:30:00Z'))).toBe('scaduto');
  });

  it('valida esito e anticipo', () => {
    expect(schemaEsitoGiacenza.parse({ esito: 'eliminata', nota: '  ' })).toEqual({
      esito: 'eliminata',
      nota: null,
    });
    expect(schemaEsitoGiacenza.safeParse({ esito: 'in_giacenza' }).success).toBe(false);
    expect(schemaImpostazioniGiacenze.safeParse({ preavvisoGiorni: 366 }).success).toBe(false);
    expect(schemaImpostazioniGiacenze.parse({ preavvisoGiorni: null })).toEqual({
      preavvisoGiorni: null,
    });
  });
});
