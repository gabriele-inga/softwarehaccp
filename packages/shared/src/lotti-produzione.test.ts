import { describe, expect, it } from 'vitest';
import {
  aggiungiGiorni,
  chiaveProgressivo,
  componiCodiceLotto,
  erroriFormatoCodiceLotto,
  giornoDellAnno,
  lottoUtilizzabile,
  schemaDatiFormatoCodiceLotto,
  statoEffettivoLotto,
} from './lotti-produzione.js';

describe('F-204: formato del codice lotto', () => {
  it('compone data, giorno dell’anno, prodotto e progressivo con zeri', () => {
    expect(
      componiCodiceLotto('{PROD}{AA}{GGG}-{NN}', {
        data: '2026-12-12',
        progressivo: 3,
        codiceProdotto: 'SUGO',
      }),
    ).toBe('SUGO26346-03');
    expect(componiCodiceLotto('L{AAAA}{MM}{GG}/{N}', { data: '2026-01-05', progressivo: 12 })).toBe(
      'L20260105/12',
    );
    expect(componiCodiceLotto('{NNNN}', { data: '2026-01-05', progressivo: 12345 })).toBe('12345');
  });

  it('giorno dell’anno anche negli anni bisestili', () => {
    expect(giornoDellAnno('2026-01-01')).toBe(1);
    expect(giornoDellAnno('2026-12-31')).toBe(365);
    expect(giornoDellAnno('2028-12-31')).toBe(366);
    expect(giornoDellAnno('2028-03-01')).toBe(61);
  });

  it('rifiuta formati che genererebbero codici ripetuti o non validi', () => {
    const e = (formato: string, azzeramento: 'giorno' | 'anno' | 'mai', perProdotto = false) =>
      erroriFormatoCodiceLotto({ formato, azzeramento, perProdotto });
    expect(e('{AA}{GGG}-{NN}', 'giorno')).toEqual([]);
    expect(e('{AAAA}{MM}{GG}{NNN}', 'giorno')).toEqual([]);
    expect(e('{NNNNNN}', 'mai')).toEqual([]);
    expect(e('', 'mai')).toEqual(['vuoto']);
    expect(e('{AA}{GGG}', 'giorno')).toContain('progressivo_assente');
    expect(e('{N}-{NN}', 'mai')).toContain('progressivo_ripetuto');
    expect(e('{AA}-{NN}', 'giorno')).toContain('manca_giorno');
    expect(e('{GG}{MM}-{NN}', 'giorno')).toContain('manca_anno');
    expect(e('{NN}', 'anno')).toContain('manca_anno');
    expect(e('{AA}{NN}', 'anno', true)).toContain('manca_prodotto');
    expect(e('{XX}{N}', 'mai')).toContain('segnaposto_sconosciuto');
    expect(e('LOT {N}', 'mai')).toContain('carattere_non_ammesso');
    expect(e('{AA{N}', 'mai')).toContain('carattere_non_ammesso');
    expect(e(`${'X'.repeat(60)}{N}`, 'mai')).toContain('troppo_lungo');
    expect(
      schemaDatiFormatoCodiceLotto.safeParse({ formato: '{AA}-{NN}', azzeramento: 'giorno' })
        .success,
    ).toBe(false);
  });

  it('chiave del progressivo per periodo e prodotto', () => {
    const r = '00000000-0000-4000-8000-000000000001';
    expect(chiaveProgressivo({ azzeramento: 'giorno', perProdotto: false }, '2026-12-12', r)).toBe(
      '2026-12-12',
    );
    expect(chiaveProgressivo({ azzeramento: 'anno', perProdotto: true }, '2026-12-12', r)).toBe(
      `2026|${r}`,
    );
    expect(chiaveProgressivo({ azzeramento: 'mai', perProdotto: false }, '2026-12-12', r)).toBe('');
  });

  it('scadenza dalla durata e stato effettivo', () => {
    expect(aggiungiGiorni('2026-12-25', 10)).toBe('2027-01-04');
    expect(aggiungiGiorni('2028-02-28', 1)).toBe('2028-02-29');
    expect(statoEffettivoLotto('aperto', 0)).toBe('esaurito');
    expect(statoEffettivoLotto('bloccato', 0)).toBe('bloccato');
    expect(statoEffettivoLotto('rilasciato', 2)).toBe('rilasciato');
    expect(lottoUtilizzabile('rilasciato', 2)).toBe(true);
    expect(lottoUtilizzabile('bloccato', 2)).toBe(false);
    expect(lottoUtilizzabile('aperto', 0)).toBe(false);
  });
});
