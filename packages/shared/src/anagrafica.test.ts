import { describe, expect, it } from 'vitest';
import {
  codiceFiscaleValido,
  partitaIvaValida,
  schemaModificaAzienda,
  schemaNuovaAzienda,
} from './anagrafica.js';

describe('Partita IVA (F-017)', () => {
  it.each(['01234567897', '00743110157', '12345678903'])('%s valida', (p) => {
    expect(partitaIvaValida(p)).toBe(true);
  });
  it.each(['01234567890', '0123456789', '012345678977', 'ABCDEFGHIJK', ''])(
    '%s non valida',
    (p) => {
      expect(partitaIvaValida(p)).toBe(false);
    },
  );
});

describe('codice fiscale (F-017)', () => {
  it.each([
    'RSSMRA85T10A562S',
    'rssmra85t10a562s',
    // Omocodia: cifre sostituite da lettere, carattere di controllo ricalcolato.
    'RSSMRA85T10A56NH',
    // Soggetto diverso da persona fisica: 11 cifre.
    '00743110157',
  ])('%s valido', (cf) => {
    expect(codiceFiscaleValido(cf)).toBe(true);
  });
  it.each(['RSSMRA85T10A562A', 'RSSMRA85T10A562', 'RSSMRA85Z10A562S', '00743110158', ''])(
    '%s non valido',
    (cf) => {
      expect(codiceFiscaleValido(cf)).toBe(false);
    },
  );
});

describe('schemi azienda', () => {
  it('campi vuoti diventano null, CF in maiuscolo, errori in italiano', () => {
    expect(
      schemaNuovaAzienda.parse({
        ragioneSociale: '  Trattoria da Esempio ',
        piva: '',
        codiceFiscale: 'rssmra85t10a562s',
        tipologiaAttivita: ' Ristorante ',
      }),
    ).toEqual({
      ragioneSociale: 'Trattoria da Esempio',
      piva: null,
      codiceFiscale: 'RSSMRA85T10A562S',
      tipologiaAttivita: 'Ristorante',
    });
    const r = schemaNuovaAzienda.safeParse({ ragioneSociale: '', piva: '12345678901' });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toEqual([
      'Campo obbligatorio',
      'Partita IVA non valida: controlla le cifre',
    ]);
    // F-404 (collaudo B-38): lunghezza sbagliata e cifra di controllo sbagliata, messaggi diversi.
    expect(
      schemaNuovaAzienda
        .safeParse({ ragioneSociale: 'Bar', piva: '123' })
        .error?.issues.map((i) => i.message),
    ).toEqual(['La Partita IVA è fatta di 11 cifre']);
  });

  it('modifica parziale', () => {
    expect(schemaModificaAzienda.parse({ logoFileId: null })).toEqual({ logoFileId: null });
    expect(schemaModificaAzienda.parse({})).toEqual({});
  });
});
