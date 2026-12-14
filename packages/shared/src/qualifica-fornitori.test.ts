import { describe, expect, it } from 'vitest';
import {
  CONFIGURAZIONE_QUALIFICA_VUOTA,
  CRITERI_QUALIFICA_ESEMPIO,
  TIPI_FORNITORE_ESEMPIO,
  azioneRicevimento,
  criteriApplicabili,
  prossimaRivalutazione,
  riesameConsigliato,
  schemaDatiConfigurazioneQualifica,
  schemaDatiCriterio,
  schemaNuovaValutazione,
  schemaValoreFornitore,
  statoDocumentoRichiesto,
  statoQualificaPubblico,
  verificaValutazione,
} from './index.js';

const ID = (n: number) => `00000000-0000-4000-8000-00000000000${String(n)}`;
const criteri = [
  { id: ID(1), nome: 'Numero', tipoRisposta: 'si_no', punteggioMax: null, obbligatorio: true },
  { id: ID(2), nome: 'Voto', tipoRisposta: 'punteggio', punteggioMax: 5, obbligatorio: false },
  { id: ID(3), nome: 'Scheda', tipoRisposta: 'documento', punteggioMax: null, obbligatorio: true },
] as const;
const attiva = { attiva: true, conRiserva: true };

describe('qualifica fornitori: nessun default', () => {
  it('senza configurazione la qualifica è spenta e non ci sono soglie, intervalli né preavvisi', () => {
    expect(CONFIGURAZIONE_QUALIFICA_VUOTA).toMatchObject({
      attiva: false,
      tipiFornitore: [],
      azioneRicevimento: 'avviso',
      sogliaNcRiesame: null,
      rivalutazioneIntervallo: null,
      preavvisoRivalutazioneGiorni: null,
    });
    expect(schemaDatiConfigurazioneQualifica.parse({})).toEqual({});
  });

  it('il modello di esempio ha una fonte per ogni criterio e nessun testo di conformità', () => {
    expect(CRITERI_QUALIFICA_ESEMPIO.length).toBeGreaterThan(0);
    for (const c of CRITERI_QUALIFICA_ESEMPIO) expect(c.fonte.length).toBeGreaterThan(0);
    const testi = JSON.stringify([CRITERI_QUALIFICA_ESEMPIO, TIPI_FORNITORE_ESEMPIO]);
    // «non conformità» e «certificazione volontaria» sono ammesse: mai giudizi sul fornitore.
    expect(testi).not.toMatch(/\bconforme\b|\bcertificato\b|\ba norma\b/i);
  });
});

describe('criteri', () => {
  it('punteggio con scala, documento con categoria', () => {
    expect(schemaDatiCriterio.safeParse({ nome: 'A', tipoRisposta: 'si_no' }).success).toBe(true);
    expect(schemaDatiCriterio.safeParse({ nome: 'A', tipoRisposta: 'punteggio' }).success).toBe(
      false,
    );
    expect(
      schemaDatiCriterio.safeParse({ nome: 'A', tipoRisposta: 'punteggio', punteggioMax: 10 })
        .success,
    ).toBe(true);
    expect(
      schemaDatiCriterio.safeParse({ nome: 'A', tipoRisposta: 'si_no', punteggioMax: 10 }).success,
    ).toBe(false);
    expect(schemaDatiCriterio.safeParse({ nome: 'A', tipoRisposta: 'documento' }).success).toBe(
      false,
    );
  });

  it('applicabili: attivi, per tutti i tipi o per quello del fornitore, in ordine', () => {
    const c = [
      { n: 'b', attivo: true, tipiFornitore: [], ordine: 2 },
      { n: 'a', attivo: true, tipiFornitore: ['Trasportatore'], ordine: 1 },
      { n: 'x', attivo: false, tipiFornitore: [], ordine: 0 },
    ];
    expect(criteriApplicabili(c, null).map((x) => x.n)).toEqual(['b']);
    expect(criteriApplicabili(c, 'Trasportatore').map((x) => x.n)).toEqual(['a', 'b']);
  });

  it('documento richiesto: presente, in scadenza, scaduto, mancante', () => {
    expect(statoDocumentoRichiesto([])).toBe('mancante');
    expect(statoDocumentoRichiesto(['scaduto', 'nessuna'])).toBe('presente');
    expect(statoDocumentoRichiesto(['scaduto', 'in_scadenza'])).toBe('in_scadenza');
    expect(statoDocumentoRichiesto(['scaduto'])).toBe('scaduto');
  });
});

describe('valutazioni e transizioni', () => {
  it('motivazione obbligatoria', () => {
    expect(schemaNuovaValutazione.safeParse({ stato: 'sospeso', motivazione: '  ' }).success).toBe(
      false,
    );
    expect(schemaNuovaValutazione.safeParse({ stato: 'sospeso', motivazione: 'NC' }).success).toBe(
      true,
    );
  });

  it('qualifica spenta e «con riserva» non in uso', () => {
    const base = { stato: 'sospeso' as const, criteri, esiti: [] };
    expect(verificaValutazione({ ...base, configurazione: { ...attiva, attiva: false } })).toEqual({
      codice: 'qualifica_spenta',
    });
    expect(
      verificaValutazione({
        ...base,
        stato: 'qualificato_con_riserva',
        configurazione: { ...attiva, conRiserva: false },
      }),
    ).toEqual({ codice: 'con_riserva_disattivato' });
  });

  it('qualificato solo con gli obbligatori soddisfatti; gli altri stati sempre', () => {
    const esiti = [
      { criterioId: ID(1), valore: 'si' as const },
      { criterioId: ID(3), valore: 'mancante' as const },
    ];
    expect(
      verificaValutazione({ configurazione: attiva, stato: 'qualificato', criteri, esiti }),
    ).toEqual({ codice: 'obbligatori_non_soddisfatti', criteri: ['Scheda'] });
    for (const stato of [
      'qualificato_con_riserva',
      'sospeso',
      'non_qualificato',
      'da_valutare',
    ] as const)
      expect(verificaValutazione({ configurazione: attiva, stato, criteri, esiti })).toBeNull();
    expect(
      verificaValutazione({
        configurazione: attiva,
        stato: 'qualificato',
        criteri,
        esiti: [
          { criterioId: ID(1), valore: 'na' },
          { criterioId: ID(3), valore: 'in_scadenza' },
        ],
      }),
    ).toBeNull();
    expect(
      verificaValutazione({
        configurazione: attiva,
        stato: 'qualificato',
        criteri,
        esiti: [{ criterioId: ID(1), valore: 'no' }],
      }),
    ).toMatchObject({ codice: 'obbligatori_non_soddisfatti' });
  });

  it('risposte coerenti con il tipo e la scala del criterio', () => {
    const v = (esiti: { criterioId: string; valore: 'si' | number | null }[]) =>
      verificaValutazione({ configurazione: attiva, stato: 'sospeso', criteri, esiti });
    expect(v([{ criterioId: ID(9), valore: 'si' }])).toMatchObject({
      codice: 'criterio_sconosciuto',
    });
    expect(v([{ criterioId: ID(2), valore: 6 }])).toMatchObject({
      codice: 'punteggio_fuori_scala',
    });
    expect(v([{ criterioId: ID(2), valore: 'si' }])).toMatchObject({ codice: 'tipo_risposta' });
    expect(v([{ criterioId: ID(1), valore: 3 }])).toMatchObject({ codice: 'tipo_risposta' });
    expect(v([{ criterioId: ID(2), valore: 5 }])).toBeNull();
  });

  it('prossima rivalutazione: indicata, dall’intervallo per i qualificati, altrimenti nessuna', () => {
    const intervallo = { ogni: 6, unita: 'mesi' } as const;
    expect(
      prossimaRivalutazione({
        oggi: '2026-12-12',
        stato: 'qualificato',
        indicata: undefined,
        intervallo,
      }),
    ).toBe('2027-06-12');
    expect(
      prossimaRivalutazione({
        oggi: '2026-12-12',
        stato: 'qualificato',
        indicata: null,
        intervallo,
      }),
    ).toBeNull();
    expect(
      prossimaRivalutazione({
        oggi: '2026-12-12',
        stato: 'sospeso',
        indicata: undefined,
        intervallo,
      }),
    ).toBeNull();
    expect(
      prossimaRivalutazione({
        oggi: '2026-12-12',
        stato: 'qualificato',
        indicata: undefined,
        intervallo: null,
      }),
    ).toBeNull();
  });
});

describe('stato e ricevimento', () => {
  it('stato mostrato solo con la qualifica attiva; mai valutato = in valutazione', () => {
    expect(statoQualificaPubblico({ attiva: false }, 'sospeso')).toBeNull();
    expect(statoQualificaPubblico({ attiva: true }, null)).toBe('da_valutare');
    expect(statoQualificaPubblico({ attiva: true }, 'sospeso')).toBe('sospeso');
  });

  it('avviso di default, blocco solo se configurato, solo per sospesi e non qualificati', () => {
    const avviso = { attiva: true, azioneRicevimento: 'avviso' as const };
    const blocco = { attiva: true, azioneRicevimento: 'blocco' as const };
    expect(azioneRicevimento(avviso, 'sospeso')).toBe('avviso');
    expect(azioneRicevimento(blocco, 'non_qualificato')).toBe('blocco');
    expect(azioneRicevimento(blocco, 'qualificato_con_riserva')).toBeNull();
    expect(azioneRicevimento(blocco, 'da_valutare')).toBeNull();
    expect(azioneRicevimento({ ...blocco, attiva: false }, 'sospeso')).toBeNull();
  });

  it('riesame proposto solo con una soglia configurata', () => {
    expect(riesameConsigliato(null, 50)).toBe(false);
    expect(riesameConsigliato(3, 2)).toBe(false);
    expect(riesameConsigliato(3, 3)).toBe(true);
  });

  it('il valore del campo fornitore accetta stato e motivazione, nient’altro', () => {
    const id = ID(1);
    expect(schemaValoreFornitore.safeParse({ id, nome: 'X' }).success).toBe(true);
    expect(
      schemaValoreFornitore.safeParse({
        id,
        nome: 'X',
        statoQualifica: 'sospeso',
        motivoQualifica: 'Unico disponibile',
      }).success,
    ).toBe(true);
    expect(schemaValoreFornitore.safeParse({ id, nome: 'X', altro: 1 }).success).toBe(false);
  });
});
