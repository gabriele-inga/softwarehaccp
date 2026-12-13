import { describe, expect, it } from 'vitest';
import {
  CAMPI_DATI_LEGALI,
  CAMPI_TITOLARE,
  intestazioneExport,
  riferimentiIntestazione,
  schemaModificaDatiLegali,
  schemaModificaScia,
  schemaNuovoAllegatoLegale,
} from './dati-legali.js';

describe('dati del titolare, SCIA e visura (F-171)', () => {
  it('nessun campo obbligatorio: oggetto vuoto valido, vuoti ⇒ null', () => {
    expect(schemaModificaDatiLegali.parse({})).toEqual({});
    expect(schemaModificaScia.parse({})).toEqual({});
    expect(
      schemaModificaDatiLegali.parse({ titolareNome: '  ', pec: '', titolareCodiceFiscale: '' }),
    ).toEqual({ titolareNome: null, pec: null, titolareCodiceFiscale: null });
    expect(schemaModificaScia.parse({ dataPresentazione: '', comuneSuap: ' SUAP ' })).toEqual({
      dataPresentazione: null,
      comuneSuap: 'SUAP',
    });
  });

  it('controlli formali: codice fiscale e provincia in maiuscolo, email, CAP, date ISO', () => {
    expect(
      schemaModificaDatiLegali.parse({
        titolareCodiceFiscale: 'rssmra85t10a562s',
        sedeLegaleProvincia: 'rm',
      }),
    ).toEqual({ titolareCodiceFiscale: 'RSSMRA85T10A562S', sedeLegaleProvincia: 'RM' });
    for (const errato of [
      { titolareCodiceFiscale: 'RSSMRA85T10A562A' },
      { titolareEmail: 'mario' },
      { pec: 'x@' },
      { sedeLegaleCap: '1234' },
      { sedeLegaleProvincia: 'Roma' },
    ])
      expect(schemaModificaDatiLegali.safeParse(errato).success, JSON.stringify(errato)).toBe(
        false,
      );
    expect(schemaModificaScia.safeParse({ riconoscimentoData: '2026-13-01' }).success).toBe(false);
    expect(schemaNuovoAllegatoLegale.safeParse({ fileId: 'x' }).success).toBe(false);
  });

  it('i campi del titolare sono un sottoinsieme dei dati legali', () => {
    for (const c of CAMPI_TITOLARE) expect(CAMPI_DATI_LEGALI).toContain(c);
  });

  it('riferimenti per i PDF: solo dati dell’impresa e della sede, vuoti se mancano', () => {
    expect(riferimentiIntestazione({})).toBe('');
    expect(
      riferimentiIntestazione({
        piva: '12345678903',
        numeroRea: '1234567',
        cameraCommercio: 'RM',
        numeroProtocollo: 'P-42',
        dataPresentazione: '2026-03-15',
        riconoscimentoNumero: 'IT 123',
      }),
    ).toBe(
      'P.IVA 12345678903 · REA RM 1234567 · SCIA n. P-42 del 15/03/2026 · Riconoscimento IT 123',
    );
    expect(riferimentiIntestazione({ dataPresentazione: '2026-03-15' })).toBe(
      'SCIA del 15/03/2026',
    );
  });

  it('intestazione dei PDF: riferimenti composti, vuoti ⇒ null', () => {
    expect(
      intestazioneExport(
        { azienda: 'Trattoria', sede: 'Centro', riferimenti: { piva: '12345678903' } },
        null,
      ),
    ).toEqual({
      azienda: 'Trattoria',
      sede: 'Centro',
      logo: null,
      riferimenti: 'P.IVA 12345678903',
    });
    expect(
      intestazioneExport({ azienda: 'T', sede: null, riferimenti: {} }, 'data:x').riferimenti,
    ).toBeNull();
  });
});
