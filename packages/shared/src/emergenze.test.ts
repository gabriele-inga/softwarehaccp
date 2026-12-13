import { describe, expect, it } from 'vitest';
import {
  passiFatti,
  PROPOSTE_TIPI_EMERGENZA,
  schemaAttivazioneEmergenza,
  schemaDatiTipoEmergenza,
  schemaNuovoEventoEmergenza,
} from './emergenze.js';

const TIPO = 'a0000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

describe('emergenze (F-209)', () => {
  it('attivazione solo con la conferma esplicita e un motivo', () => {
    expect(
      schemaAttivazioneEmergenza.safeParse({
        tipoId: TIPO,
        motivo: 'Frigo a 12 °C',
        conferma: true,
      }).success,
    ).toBe(true);
    expect(
      schemaAttivazioneEmergenza.safeParse({ tipoId: TIPO, motivo: 'x', conferma: false }).success,
    ).toBe(false);
    expect(
      schemaAttivazioneEmergenza.safeParse({ tipoId: TIPO, motivo: '  ', conferma: true }).success,
    ).toBe(false);
  });

  it('tipo: testi facoltativi vuoti diventano null, ruoli dall’elenco', () => {
    const r = schemaDatiTipoEmergenza.parse({
      nome: ' Guasto ',
      descrizione: '',
      passi: [{ testo: 'Chiudi il frigo', responsabile: '' }],
      contatti: null,
      gravitaId: null,
      ruoliAvviso: ['responsabile_haccp'],
      tracciabilita: false,
      attivo: true,
    });
    expect(r).toMatchObject({
      nome: 'Guasto',
      descrizione: null,
      passi: [{ testo: 'Chiudi il frigo', responsabile: null }],
    });
    expect(schemaDatiTipoEmergenza.safeParse({ ...r, ruoliAvviso: ['cuoco'] }).success).toBe(false);
  });

  it('eventi: nota con testo, foto con file, passo con indice', () => {
    expect(schemaNuovoEventoEmergenza.safeParse({ tipo: 'nota', testo: '' }).success).toBe(false);
    expect(schemaNuovoEventoEmergenza.safeParse({ tipo: 'foto', testo: null }).success).toBe(false);
    expect(
      schemaNuovoEventoEmergenza.safeParse({ tipo: 'passo', passo: 2, testo: null }).success,
    ).toBe(true);
    expect(schemaNuovoEventoEmergenza.safeParse({ tipo: 'chiusura', testo: 'x' }).success).toBe(
      false,
    );
  });

  it('passi fatti senza doppioni e in ordine', () => {
    expect(
      passiFatti([
        { tipo: 'attivazione', passo: null },
        { tipo: 'passo', passo: 2 },
        { tipo: 'passo', passo: 0 },
        { tipo: 'passo', passo: 2 },
        { tipo: 'nota', passo: null },
      ]),
    ).toEqual([0, 2]);
  });

  it('le proposte hanno solo nome e collegamento alla tracciabilità', () => {
    for (const p of PROPOSTE_TIPI_EMERGENZA)
      expect(Object.keys(p).sort()).toEqual(['nome', 'tracciabilita']);
  });
});
