import { describe, expect, it } from 'vitest';
import { SEZIONI_PIANO_PARTENZA } from './piano-haccp.js';
import { TIPOLOGIE_ATTIVITA } from './procedure.js';
import {
  AVVISO_BOZZA_QUESTIONARIO,
  ATTREZZATURE_QUESTIONARIO,
  bozzaDaQuestionario,
  FASI_QUESTIONARIO,
  fasiPerTipologia,
  schemaQuestionarioPiano,
} from './questionario-piano.js';

const tutte = {
  fasi: FASI_QUESTIONARIO.map((f) => f.codice),
  attrezzature: ATTREZZATURE_QUESTIONARIO.map((a) => a.codice),
};

describe('questionario del piano (F-153)', () => {
  it('ogni tipologia ha fasi proposte nell’ordine del flusso', () => {
    for (const t of TIPOLOGIE_ATTIVITA) {
      const fasi = fasiPerTipologia(t);
      expect(fasi[0]).toBe('ricevimento');
      const ordine = FASI_QUESTIONARIO.map((f) => f.codice);
      expect([...fasi].sort((a, b) => ordine.indexOf(a) - ordine.indexOf(b))).toEqual(fasi);
    }
    expect(fasiPerTipologia('negozio')).not.toContain('cottura');
  });

  it('la bozza riporta le risposte, nell’ordine del flusso e non in quello scelto', () => {
    const b = bozzaDaQuestionario({
      tipologia: 'gastronomia',
      fasi: ['cottura', 'ricevimento'],
      attrezzature: ['friggitrice'],
      prodotti: 'Primi piatti <b>da asporto</b>',
    });
    expect(b.fasi).toEqual(['Ricevimento delle merci', 'Cottura']);
    expect(b.sezioni['attivita']).toContain('Gastronomia');
    expect(b.sezioni['attivita']).toContain('- Friggitrice');
    expect(b.sezioni['prodotti']).toContain('Primi piatti da asporto');
    expect(b.sezioni['registrazioni']).toContain('Oli di frittura');
  });

  it('non genera testi normativi: niente numeri, niente pericoli o punti critici', () => {
    const chiavi = new Set(SEZIONI_PIANO_PARTENZA.map((s) => s.chiave));
    for (const t of TIPOLOGIE_ATTIVITA) {
      const b = bozzaDaQuestionario({ tipologia: t, ...tutte });
      expect(Object.keys(b.sezioni).sort()).toEqual(
        ['attivita', 'prerequisiti', 'processo', 'prodotti', 'registrazioni'].sort(),
      );
      for (const [chiave, testo] of Object.entries(b.sezioni)) {
        expect(chiavi.has(chiave)).toBe(true);
        expect(testo.startsWith(AVVISO_BOZZA_QUESTIONARIO)).toBe(true);
        expect(testo).not.toMatch(/\d/);
        expect(testo).not.toMatch(/\b(conform|certificat|a norma)/i);
      }
    }
  });

  it('rifiuta risposte vuote o ripetute', () => {
    const base = { tipologia: 'bar', fasi: ['ricevimento'], attrezzature: [] };
    expect(schemaQuestionarioPiano.safeParse(base).success).toBe(true);
    expect(schemaQuestionarioPiano.safeParse({ ...base, fasi: [] }).success).toBe(false);
    expect(
      schemaQuestionarioPiano.safeParse({ ...base, fasi: ['ricevimento', 'ricevimento'] }).success,
    ).toBe(false);
    expect(schemaQuestionarioPiano.safeParse({ ...base, fasi: ['volo'] }).success).toBe(false);
  });
});
