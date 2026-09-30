/** Macchina a stati delle NC (F-051) e codice progressivo. */
import { describe, expect, it } from 'vitest';
import {
  codiceNc,
  ncFinale,
  STATI_NC,
  transizioneDaApprovare,
  transizioneValida,
  transizioniDa,
  type StatoNc,
} from './nc.js';

describe('macchina a stati delle NC', () => {
  it('solo i passaggi previsti', () => {
    const validi: [StatoNc, StatoNc][] = [
      ['aperta', 'in_trattamento'],
      ['aperta', 'annullata'],
      ['in_trattamento', 'in_verifica'],
      ['in_trattamento', 'annullata'],
      ['in_verifica', 'chiusa'],
      ['in_verifica', 'in_trattamento'],
      ['in_verifica', 'annullata'],
    ];
    for (const da of STATI_NC) {
      for (const a of STATI_NC) {
        const atteso = validi.some(([x, y]) => x === da && y === a);
        expect(transizioneValida(da, a), `${da} → ${a}`).toBe(atteso);
      }
    }
  });
  it('stati finali e passaggi da approvare', () => {
    expect(STATI_NC.filter(ncFinale)).toEqual(['chiusa', 'annullata']);
    expect(transizioniDa('chiusa')).toEqual([]);
    // Niente scorciatoie: da aperta non si chiude.
    expect(transizioneValida('aperta', 'chiusa')).toBe(false);
    expect(STATI_NC.filter(transizioneDaApprovare)).toEqual(['chiusa', 'annullata']);
  });
  it('codice NC-AAAA-NNNN', () => {
    expect(codiceNc(2026, 42)).toBe('NC-2026-0042');
    expect(codiceNc(2026, 12345)).toBe('NC-2026-12345');
  });
});
