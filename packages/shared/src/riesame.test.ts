import { describe, expect, it } from 'vitest';
import { schemaConfigurazioneRiesame, schemaDatiRiesame, statoScadenzaRiesame } from './riesame.js';

describe('riesame periodico (F-228)', () => {
  it('senza data configurata nulla scade; con data e preavviso calcola lo stato', () => {
    const oggi = '2026-12-11';
    expect(statoScadenzaRiesame({ prossimoIl: null, preavvisoGiorni: 30 }, oggi)).toBe(
      'non_programmato',
    );
    // ESEMPIO – valore dimostrativo: preavviso e date solo per la prova.
    expect(statoScadenzaRiesame({ prossimoIl: '2026-12-10', preavvisoGiorni: null }, oggi)).toBe(
      'scaduto',
    );
    expect(statoScadenzaRiesame({ prossimoIl: '2026-12-20', preavvisoGiorni: 30 }, oggi)).toBe(
      'in_scadenza',
    );
    // Senza preavviso non c'è "in scadenza": solo in corso o scaduto.
    expect(statoScadenzaRiesame({ prossimoIl: '2026-12-20', preavvisoGiorni: null }, oggi)).toBe(
      'in_corso',
    );
  });

  it('configurazione senza valori predefiniti', () => {
    expect(schemaConfigurazioneRiesame.parse({})).toEqual({});
    expect(schemaConfigurazioneRiesame.safeParse({ preavvisoGiorni: 0 }).success).toBe(false);
  });

  it('con esito "modifiche necessarie" le modifiche decise sono obbligatorie', () => {
    const base = { eseguitoIl: '2026-12-01', eseguitoDaTesto: 'Responsabile HACCP' };
    expect(schemaDatiRiesame.safeParse({ ...base, esito: 'nessuna_modifica' }).success).toBe(true);
    expect(
      schemaDatiRiesame.safeParse({ ...base, esito: 'modifiche_necessarie', modifiche: '  ' })
        .success,
    ).toBe(false);
    expect(
      schemaDatiRiesame.safeParse({
        ...base,
        esito: 'modifiche_necessarie',
        modifiche: 'Aggiornare la sezione dei prerequisiti',
      }).success,
    ).toBe(true);
  });
});
