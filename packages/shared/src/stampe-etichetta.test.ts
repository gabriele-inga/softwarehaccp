/** F-307: stampa delle etichette di prodotto su fogli e rotoli (richieste e controllo delle misure). */
import { describe, expect, it } from 'vitest';
import {
  etichettaEntra,
  postiPerPagina,
  schemaRichiestaRistampaEtichette,
  schemaRichiestaStampaEtichette,
} from './stampe-etichetta.js';

const ID = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

describe('stampa delle etichette di prodotto (F-307)', () => {
  it("l'etichetta entra solo in posti grandi almeno quanto il suo formato", () => {
    // A4 2 × 2 (105 × 148,5): il formato completo (105 × 148) entra, con la tolleranza.
    expect(
      etichettaEntra('completo', { etichettaLarghezzaMm: 105, etichettaAltezzaMm: 148.5 }),
    ).toBe(true);
    expect(
      etichettaEntra('completo', { etichettaLarghezzaMm: 104.9, etichettaAltezzaMm: 148 }),
    ).toBe(false);
    expect(etichettaEntra('completo', { etichettaLarghezzaMm: 70, etichettaAltezzaMm: 37 })).toBe(
      false,
    );
    // Rotolo 62 × 29: nemmeno la minima (30 × 30) entra; nel 62 × 30 sì.
    expect(etichettaEntra('minima', { etichettaLarghezzaMm: 62, etichettaAltezzaMm: 29 })).toBe(
      false,
    );
    expect(etichettaEntra('minima', { etichettaLarghezzaMm: 62, etichettaAltezzaMm: 30 })).toBe(
      true,
    );
  });

  it('posti per pagina: griglia nel foglio, uno nel rotolo', () => {
    expect(postiPerPagina({ tipo: 'foglio', colonne: 3, righe: 8 })).toBe(24);
    expect(postiPerPagina({ tipo: 'rotolo', colonne: 1, righe: 1 })).toBe(1);
  });

  it('richiesta: valori predefiniti e limiti', () => {
    expect(schemaRichiestaStampaEtichette.parse({ formatoStampaId: ID, copie: 3 })).toMatchObject({
      salta: 0,
      formato: 'completo',
      codice: 'nessuno',
      lingua: 'it',
    });
    expect(
      schemaRichiestaStampaEtichette.safeParse({ formatoStampaId: ID, copie: 0 }).success,
    ).toBe(false);
    expect(
      schemaRichiestaStampaEtichette.safeParse({ formatoStampaId: ID, copie: 501 }).success,
    ).toBe(false);
    expect(schemaRichiestaRistampaEtichette.parse({ copie: 2 })).toEqual({ copie: 2, salta: 0 });
  });
});
