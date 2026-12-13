import { describe, expect, it } from 'vitest';
import {
  AMBITI_CATALOGO,
  CATALOGO_RIFERIMENTI,
  schemaDatiRiferimento,
  schemaImportaCatalogo,
} from './riferimenti.js';

// F-105: il catalogo di piattaforma (fonte: docs/ricerche/F-105-riferimenti-normativi.md).
const DOMINI_UFFICIALI = ['eur-lex.europa.eu', 'www.normattiva.it', 'www.salute.gov.it'];

describe('catalogo di piattaforma dei riferimenti (F-105)', () => {
  it('codici unici e stabili', () => {
    const codici = CATALOGO_RIFERIMENTI.map((v) => v.codice);
    expect(new Set(codici).size).toBe(codici.length);
    for (const c of codici) expect(c).toMatch(/^[a-z0-9-]+$/);
  });

  it('ogni voce ha estremi, link a un sito istituzionale e data di verifica', () => {
    for (const v of CATALOGO_RIFERIMENTI) {
      expect(AMBITI_CATALOGO).toContain(v.ambito);
      expect(DOMINI_UFFICIALI, v.codice).toContain(new URL(v.url).hostname);
      expect(new URL(v.url).protocol).toBe('https:');
      expect(v.verificatoIl).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(v.estremi.length).toBeGreaterThan(0);
      // Le voci si importano come riferimenti normali: rispettano i limiti dei campi.
      expect(
        schemaDatiRiferimento.safeParse({ ...v, note: v.note === '' ? null : v.note }).success,
        v.codice,
      ).toBe(true);
    }
  });

  it('copre UE, norme nazionali e Ministero della Salute', () => {
    expect(new Set(CATALOGO_RIFERIMENTI.map((v) => v.ambito))).toEqual(new Set(AMBITI_CATALOGO));
  });

  it('niente diciture di conformità nei testi', () => {
    const testi = CATALOGO_RIFERIMENTI.map((v) => `${v.titolo} ${v.note}`).join(' ');
    expect(testi).not.toMatch(/\bconform|\bcertificat|\ba norma\b/i);
  });

  it('importazione: almeno una voce, nessuna ripetuta', () => {
    expect(schemaImportaCatalogo.safeParse({ codici: [] }).success).toBe(false);
    expect(schemaImportaCatalogo.safeParse({ codici: ['a', 'a'] }).success).toBe(false);
    expect(schemaImportaCatalogo.safeParse({ codici: ['ue-852-2004'] }).success).toBe(true);
  });
});
