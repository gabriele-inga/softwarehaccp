import { describe, expect, it } from 'vitest';
import {
  BLOCCHI_ETICHETTA,
  ordineCompleto,
  ordineDiStampa,
  scalaValida,
  schemaDatiLayoutEtichetta,
  spostaBlocco,
} from './layout-etichetta.js';

describe('impaginazione dell’etichetta (F-308)', () => {
  it('nessun blocco sparisce: i mancanti si aggiungono nell’ordine standard', () => {
    const o = ordineCompleto(['lotto', 'denominazione', 'lotto', 'sconosciuto']);
    expect(o.slice(0, 3)).toEqual(['lotto', 'denominazione', 'ingredienti']);
    expect([...o].sort()).toEqual([...BLOCCHI_ETICHETTA].sort());
    expect(ordineCompleto(null)).toEqual([...BLOCCHI_ETICHETTA]);
  });

  it('in Svizzera «può contenere» segue sempre gli ingredienti (F-337)', () => {
    const azienda = ['tracce', 'denominazione', 'lotto', 'ingredienti'];
    expect(ordineDiStampa(azienda).slice(0, 4)).toEqual(azienda);
    expect(ordineDiStampa(azienda, 'uk')).toEqual(ordineCompleto(azienda));
    const ch = ordineDiStampa(azienda, 'ch');
    expect(ch.slice(0, 5)).toEqual(['denominazione', 'lotto', 'ingredienti', 'contiene', 'tracce']);
    expect([...ch].sort()).toEqual([...BLOCCHI_ETICHETTA].sort());
  });

  it('il carattere si può solo ingrandire, fino al 200%', () => {
    expect(scalaValida(80)).toBe(100);
    expect(scalaValida(260)).toBe(200);
    expect(scalaValida(125)).toBe(125);
    expect(scalaValida(null)).toBe(100);
    expect(schemaDatiLayoutEtichetta.safeParse({ ordine: [], scala: 90 }).success).toBe(false);
  });

  it('sposta un blocco su e giù, fermo ai bordi', () => {
    const o = ordineCompleto(null);
    expect(spostaBlocco(o, 'ingredienti', -1).slice(0, 2)).toEqual([
      'ingredienti',
      'denominazione',
    ]);
    expect(spostaBlocco(o, 'denominazione', -1)).toEqual(o);
    expect(spostaBlocco(o, 'codice', 1)).toEqual(o);
  });
});
