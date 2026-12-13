import { describe, expect, it } from 'vitest';
import { SEZIONI_PIANO_PARTENZA } from './piano-haccp.js';
import {
  CATALOGO_PROCEDURE,
  DA_DEFINIRE,
  haSegnaposto,
  modelliPerTipologia,
  modelloProcedura,
  schemaDatiProcedura,
  schemaFiltroProcedure,
  schemaNuovaProcedura,
  SEZIONI_PROCEDURA,
  sezioniVuote,
} from './procedure.js';
import { TEMPLATE_REGISTRO } from './registri.js';

describe('catalogo delle procedure operative (F-231)', () => {
  it('ha le 26 procedure del §22 del Word, con codici unici e numerate in ordine', () => {
    expect(CATALOGO_PROCEDURE).toHaveLength(26);
    expect(new Set(CATALOGO_PROCEDURE.map((m) => m.codice)).size).toBe(26);
    expect(CATALOGO_PROCEDURE.map((m) => m.numero)).toEqual(
      Array.from({ length: 26 }, (_, i) => i + 1),
    );
    expect(CATALOGO_PROCEDURE[0]?.titolo).toBe('Igiene personale');
    expect(CATALOGO_PROCEDURE[25]?.codice).toBe('documenti-registrazioni');
  });

  it('ogni modello ha tutte le sezioni compilate e collegamenti validi', () => {
    const chiaviPiano = new Set(SEZIONI_PIANO_PARTENZA.map((s) => s.chiave));
    const template = new Set(TEMPLATE_REGISTRO.map((t) => t.codice));
    for (const m of CATALOGO_PROCEDURE) {
      expect(Object.keys(m.sezioni)).toEqual([...SEZIONI_PROCEDURA]);
      for (const s of SEZIONI_PROCEDURA) expect(m.sezioni[s].length, m.codice).toBeGreaterThan(0);
      for (const k of m.sezioniPiano) expect(chiaviPiano.has(k), `${m.codice} ${k}`).toBe(true);
      for (const k of m.templateRegistro) expect(template.has(k), `${m.codice} ${k}`).toBe(true);
      expect(m.tipologie.length).toBeGreaterThan(0);
      expect(m.paragrafiWord.length).toBeGreaterThan(0);
    }
  });

  it('nessun modello contiene valori numerici o diciture di conformità: solo segnaposto', () => {
    for (const m of CATALOGO_PROCEDURE) {
      const testo = [m.titolo, ...Object.values(m.sezioni)].join('\n');
      // Nessun numero (limiti, temperature, tempi, frequenze, dosaggi) nei testi.
      expect(testo, m.codice).not.toMatch(/\d/);
      expect(testo, m.codice).not.toMatch(/°|\bgradi\b|\bminuti\b|\bore\b|\bgiorni\b|\bppm\b/i);
      expect(testo.toLowerCase(), m.codice).not.toMatch(/certificat|a norma|conforme|garantisc/);
      // I valori da decidere sono segnaposto per il consulente.
      expect(haSegnaposto(m.sezioni), m.codice).toBe(true);
      expect(m.sezioni.modalita_operative).toContain(DA_DEFINIRE);
    }
  });

  it('filtra per tipologia di attività e trova i modelli per codice', () => {
    expect(modelliPerTipologia()).toHaveLength(26);
    const negozio = modelliPerTipologia('negozio').map((m) => m.codice);
    expect(negozio).toContain('igiene-personale');
    expect(negozio).not.toContain('cottura');
    expect(modelliPerTipologia('bar').map((m) => m.codice)).toContain('somministrazione');
    expect(modelloProcedura('gestione-allergeni')?.titolo).toBe('Gestione degli allergeni');
    expect(modelloProcedura('non-esiste')).toBeUndefined();
  });

  it('valida adozione, modifica e filtri', () => {
    expect(schemaNuovaProcedura.safeParse({ modelloCodice: 'cottura', sedeId: null }).success).toBe(
      true,
    );
    expect(schemaNuovaProcedura.safeParse({ modelloCodice: 'x', sedeId: null }).success).toBe(
      false,
    );
    const dati = {
      titolo: 'Igiene',
      tipologie: ['bar'],
      sezioni: sezioniVuote(),
      sezioniPiano: ['prerequisiti'],
      modelliRegistro: [],
      puntiControllo: [],
    };
    expect(schemaDatiProcedura.safeParse(dati).success).toBe(true);
    expect(schemaDatiProcedura.safeParse({ ...dati, titolo: ' ' }).success).toBe(false);
    expect(schemaDatiProcedura.safeParse({ ...dati, tipologie: ['circo'] }).success).toBe(false);
    expect(schemaDatiProcedura.safeParse({ ...dati, sezioniPiano: ['Con Spazi'] }).success).toBe(
      false,
    );
    expect(schemaFiltroProcedure.parse({ inVigore: 'true' })).toEqual({ inVigore: true });
    expect(haSegnaposto(sezioniVuote())).toBe(false);
  });
});
