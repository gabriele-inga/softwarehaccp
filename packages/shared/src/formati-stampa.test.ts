import { describe, expect, it } from 'vitest';
import {
  MODELLI_FORMATO_STAMPA,
  corpoTestoEtichetta,
  impaginaEtichette,
  problemiFormato,
  schemaDatiFormatoStampa,
  type MisureFormato,
} from './formati-stampa.js';

const a4: MisureFormato = {
  tipo: 'foglio',
  paginaLarghezzaMm: 210,
  paginaAltezzaMm: 297,
  etichettaLarghezzaMm: 70,
  etichettaAltezzaMm: 37,
  colonne: 3,
  righe: 8,
  margineAltoMm: 0.5,
  margineSinistroMm: 0,
  spazioColonneMm: 0,
  spazioRigheMm: 0,
};
const rotolo: MisureFormato = {
  ...a4,
  tipo: 'rotolo',
  paginaLarghezzaMm: 62,
  paginaAltezzaMm: 29,
  etichettaLarghezzaMm: 62,
  etichettaAltezzaMm: 29,
  colonne: 1,
  righe: 1,
  margineAltoMm: 0,
};

describe('formati di stampa (F-145)', () => {
  it('i modelli di esempio stanno nella pagina', () => {
    for (const m of MODELLI_FORMATO_STAMPA) expect(problemiFormato(m), m.codice).toEqual([]);
  });

  it('griglia troppo larga o alta: problema sul campo', () => {
    expect(problemiFormato({ ...a4, colonne: 4 })).toEqual([
      { codice: 'troppo_largo', campo: 'colonne' },
    ]);
    expect(problemiFormato({ ...a4, righe: 9 })).toEqual([
      { codice: 'troppo_alto', campo: 'righe' },
    ]);
    // Gli spazi tra le colonne contano: 3 × 70 + 2 × 1 > 210.
    expect(problemiFormato({ ...a4, spazioColonneMm: 1 })).toHaveLength(1);
  });

  it('rotolo: una etichetta per pagina, pagina = etichetta + margini', () => {
    expect(problemiFormato(rotolo)).toEqual([]);
    expect(problemiFormato({ ...rotolo, colonne: 2 })[0]?.codice).toBe('rotolo_griglia');
    expect(problemiFormato({ ...rotolo, margineAltoMm: 2 })[0]?.codice).toBe('rotolo_pagina');
    expect(problemiFormato({ ...rotolo, margineAltoMm: 2, paginaAltezzaMm: 33 })).toEqual([]);
  });

  it('lo schema rifiuta la griglia che non sta e arrotonda al decimo di mm', () => {
    const r = schemaDatiFormatoStampa.safeParse({ ...a4, nome: 'A4', colonne: 4 });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['colonne']);
    const ok = schemaDatiFormatoStampa.parse({ ...a4, nome: ' A4 ', etichettaLarghezzaMm: 69.96 });
    expect(ok).toMatchObject({ nome: 'A4', etichettaLarghezzaMm: 70 });
    expect(
      schemaDatiFormatoStampa.safeParse({ ...a4, nome: 'A4', paginaAltezzaMm: 0 }).success,
    ).toBe(false);
  });

  it('impaginazione: righe da sinistra a destra, nuove pagine, posti già usati', () => {
    const p = impaginaEtichette(a4, 26);
    expect(p).toHaveLength(2);
    expect(p[0]).toHaveLength(24);
    expect(p[0]?.[0]).toEqual({ xMm: 0, yMm: 0.5 });
    expect(p[0]?.[1]).toEqual({ xMm: 70, yMm: 0.5 });
    expect(p[0]?.[3]).toEqual({ xMm: 0, yMm: 37.5 });
    expect(p[1]).toEqual([
      { xMm: 0, yMm: 0.5 },
      { xMm: 70, yMm: 0.5 },
    ]);
    // Foglio già iniziato: si parte dal quinto posto (seconda riga, seconda colonna).
    const s = impaginaEtichette(a4, 2, 4);
    expect(s[0]).toEqual([
      { xMm: 70, yMm: 37.5 },
      { xMm: 140, yMm: 37.5 },
    ]);
    // Nel rotolo ogni etichetta è una pagina e i posti saltati non contano.
    expect(impaginaEtichette(rotolo, 3, 5)).toEqual([
      [{ xMm: 0, yMm: 0 }],
      [{ xMm: 0, yMm: 0 }],
      [{ xMm: 0, yMm: 0 }],
    ]);
    expect(impaginaEtichette(a4, 0)).toEqual([]);
  });

  it('corpo del testo tra 6 e 11 pt secondo l’altezza dell’etichetta', () => {
    expect(corpoTestoEtichetta({ etichettaAltezzaMm: 20 })).toBe(6);
    expect(corpoTestoEtichetta({ etichettaAltezzaMm: 37 })).toBe(8);
    expect(corpoTestoEtichetta({ etichettaAltezzaMm: 100 })).toBe(11);
  });
});
