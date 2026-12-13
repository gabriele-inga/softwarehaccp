import { describe, expect, it } from 'vitest';
import {
  CAMPI_AVVISO_RICHIAMO,
  dataAvvisoLeggibile,
  mancanzeAvvisoRichiamo,
  motivoRichiamoGenerico,
  schemaCampiAvvisoRichiamo,
  schemaDatiAvvisoRichiamo,
} from './avviso-richiamo.js';

const completi = schemaCampiAvvisoRichiamo.parse({
  data: '2026-12-13',
  marchio: 'Marchio',
  denominazione: 'Ravioli',
  operatore: 'Trattoria',
  lotto: 'L1',
  produttore: 'Trattoria',
  sedeStabilimento: 'Via Roma 1',
  scadenza: '20/12/2026',
  pesoVolume: '250 g',
  motivo: 'Possibile presenza di frammenti di vetro nella confezione',
  avvertenze: 'Non consumare; riportare al punto vendita. Numero verde 800 000 000.',
});

describe('avviso di richiamo (F-249)', () => {
  it('segue l’ordine visivo del modello ministeriale', () => {
    expect(CAMPI_AVVISO_RICHIAMO.slice(0, 4)).toEqual([
      'data',
      'marchio',
      'denominazione',
      'operatore',
    ]);
    expect(CAMPI_AVVISO_RICHIAMO.slice(-2)).toEqual(['motivo', 'avvertenze']);
  });

  it('chiede tutti i campi tranne il marchio di identificazione e almeno una foto', () => {
    expect(
      mancanzeAvvisoRichiamo({ campi: completi, foto1FileId: null, foto2FileId: null }),
    ).toEqual(['foto']);
    const senza = { ...completi, motivo: ' ', marchioIdentificazione: '' };
    expect(
      mancanzeAvvisoRichiamo({ campi: senza, foto1FileId: null, foto2FileId: crypto.randomUUID() }),
    ).toEqual(['motivo']);
  });

  it('salva anche un avviso incompleto e rifiuta canali ripetuti', () => {
    expect(schemaDatiAvvisoRichiamo.parse({ campi: {} }).campi.motivo).toBe('');
    expect(
      schemaDatiAvvisoRichiamo.safeParse({ campi: {}, canali: ['sito', 'sito'] }).success,
    ).toBe(false);
  });

  it('segnala un motivo generico senza toccare quelli precisi', () => {
    expect(motivoRichiamoGenerico('Prodotto non conforme')).toBe(true);
    expect(motivoRichiamoGenerico('Richiamo precauzionale')).toBe(true);
    expect(motivoRichiamoGenerico(completi.motivo)).toBe(false);
    expect(
      motivoRichiamoGenerico(
        'Presenza di Listeria monocytogenes oltre il limite rilevata dal controllo del laboratorio',
      ),
    ).toBe(false);
    expect(motivoRichiamoGenerico('')).toBe(false);
  });

  it('scrive la data in formato italiano', () => {
    expect(dataAvvisoLeggibile('2026-12-13')).toBe('13/12/2026');
    expect(dataAvvisoLeggibile('')).toBe('');
  });
});
