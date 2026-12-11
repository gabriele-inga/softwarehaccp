import { describe, expect, it } from 'vitest';
import { MODELLO_MANUALE_HACCP, schemaNuovoManuale } from './manuali.js';
import { MODELLI_DOCUMENTO_PIATTAFORMA } from './modelli-documento.js';

describe('manuale HACCP (F-174)', () => {
  it('il modello della piattaforma è solo strutturale, marcato esempio, senza diciture di conformità', () => {
    const m = MODELLI_DOCUMENTO_PIATTAFORMA.find((x) => x.codice === MODELLO_MANUALE_HACCP);
    expect(m?.titolo).toBe('Manuale HACCP (esempio)');
    expect(m?.descrizione).toMatch(/da completare a cura dell’azienda/);
    const testo = JSON.stringify(m).toLowerCase();
    expect(testo).not.toMatch(/conform|certificat|\ba norma\b|garantit/);
    // Nessun valore precompilato: solo campi vuoti da compilare.
    expect(testo).not.toMatch(/°c|\d+\s*(giorni|ore|mesi)/);
  });

  it('nuovo manuale: titolo e note facoltativi, file opzionale', () => {
    expect(schemaNuovoManuale.safeParse({}).success).toBe(true);
    expect(schemaNuovoManuale.safeParse({ titolo: '' }).success).toBe(false);
    expect(schemaNuovoManuale.safeParse({ fileId: 'x' }).success).toBe(false);
  });
});
