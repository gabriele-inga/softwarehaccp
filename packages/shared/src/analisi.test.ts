import { describe, expect, it } from 'vitest';
import {
  esitoComplessivoAnalisi,
  schemaDatiParametroAnalisi,
  schemaNuovoEsitoAnalisi,
  statoVoceAnalisi,
  valutaRisultatoAnalisi,
  voceAnalisiDaGuardare,
} from './analisi.js';
import { ESEMPI_CRITERI_ANALISI } from './analisi-esempi.js';

// ESEMPIO – valore dimostrativo: limiti usati solo per provare il calcolo.
const limite = { tipo: 'limite', limite: 100, limiteMassimo: null, unita: 'ufc/g' } as const;
const treClassi = { tipo: 'limite', limite: 50, limiteMassimo: 500, unita: 'ufc/g' } as const;
const assenza = { tipo: 'assenza', quantita: 'in 25 g' } as const;

describe('valutaRisultatoAnalisi (F-222)', () => {
  it('limite: estremo incluso, oltre ⇒ non soddisfacente', () => {
    expect(valutaRisultatoAnalisi(limite, { valore: 100 })).toBe('soddisfacente');
    expect(valutaRisultatoAnalisi(limite, { valore: 150 })).toBe('non_soddisfacente');
  });

  it('piano a tre classi: tra m e M accettabile', () => {
    expect(valutaRisultatoAnalisi(treClassi, { valore: 40 })).toBe('soddisfacente');
    expect(valutaRisultatoAnalisi(treClassi, { valore: 500 })).toBe('accettabile');
    expect(valutaRisultatoAnalisi(treClassi, { valore: 501 })).toBe('non_soddisfacente');
  });

  it('"< valore": sotto il limite soddisfacente, sopra da valutare a mano', () => {
    expect(valutaRisultatoAnalisi(limite, { valore: 10, minoreDi: true })).toBe('soddisfacente');
    expect(valutaRisultatoAnalisi(limite, { valore: 1000, minoreDi: true })).toBeNull();
  });

  it('assenza: rilevato ⇒ non soddisfacente', () => {
    expect(valutaRisultatoAnalisi(assenza, { rilevato: false })).toBe('soddisfacente');
    expect(valutaRisultatoAnalisi(assenza, { rilevato: true })).toBe('non_soddisfacente');
    expect(valutaRisultatoAnalisi(assenza, {})).toBeNull();
  });

  it('senza criterio o senza valore nessun esito calcolato', () => {
    expect(valutaRisultatoAnalisi(null, { valore: 1 })).toBeNull();
    expect(valutaRisultatoAnalisi(limite, { valore: null })).toBeNull();
  });
});

describe('esito complessivo e stato della voce (F-222)', () => {
  it('prevale il parametro peggiore', () => {
    expect(esitoComplessivoAnalisi(['soddisfacente', 'accettabile'])).toBe('accettabile');
    expect(esitoComplessivoAnalisi(['accettabile', 'da_valutare'])).toBe('da_valutare');
    expect(esitoComplessivoAnalisi(['da_valutare', 'non_soddisfacente'])).toBe('non_soddisfacente');
    expect(esitoComplessivoAnalisi(['soddisfacente'])).toBe('soddisfacente');
  });

  it('l’esito da gestire prevale sulla scadenza; senza data nessuna programmazione', () => {
    const oggi = '2026-12-11';
    const v = (prossimoIl: string | null, preavvisoGiorni: number | null, ultimoEsito = null) => ({
      prossimoIl,
      preavvisoGiorni,
      ultimoEsito,
    });
    expect(
      statoVoceAnalisi({ ...v('2027-01-01', null), ultimoEsito: 'non_soddisfacente' }, oggi),
    ).toBe('non_soddisfacente');
    expect(statoVoceAnalisi({ ...v(null, null), ultimoEsito: 'da_valutare' }, oggi)).toBe(
      'da_valutare',
    );
    expect(statoVoceAnalisi(v('2026-12-10', null), oggi)).toBe('scaduto');
    // ESEMPIO – valore dimostrativo: preavviso di 7 giorni.
    expect(statoVoceAnalisi(v('2026-12-15', 7), oggi)).toBe('in_scadenza');
    expect(statoVoceAnalisi(v('2027-03-01', 7), oggi)).toBe('in_corso');
    expect(statoVoceAnalisi(v(null, null), oggi)).toBe('non_programmato');
    expect(voceAnalisiDaGuardare('scaduto')).toBe(true);
    expect(voceAnalisiDaGuardare('in_scadenza')).toBe(false);
  });
});

describe('schemi (F-222)', () => {
  it('M deve superare m; referto non prima del campionamento', () => {
    expect(
      schemaDatiParametroAnalisi.safeParse({
        nome: 'E. coli',
        criterio: { tipo: 'limite', limite: 50, limiteMassimo: 50, unita: 'ufc/g' },
      }).success,
    ).toBe(false);
    const esito = {
      campionatoIl: '2026-12-01',
      laboratorio: 'Lab',
      risultati: [{ parametroId: '00000000-0000-4000-8000-000000000001', valore: 1 }],
    };
    expect(schemaNuovoEsitoAnalisi.safeParse(esito).success).toBe(true);
    expect(schemaNuovoEsitoAnalisi.safeParse({ ...esito, refertoIl: '2026-11-30' }).success).toBe(
      false,
    );
  });

  it('gli esempi del Reg. 2073/2005 sono marcati e validi come parametri', () => {
    for (const e of ESEMPI_CRITERI_ANALISI) {
      expect(e.fonte.startsWith('ESEMPIO – Reg. (CE) 2073/2005')).toBe(true);
      const { nome, metodo, criterio, fonte } = e;
      expect(
        schemaDatiParametroAnalisi.safeParse({ nome, metodo, criterio, fonte }).success,
        e.id,
      ).toBe(true);
    }
  });
});
