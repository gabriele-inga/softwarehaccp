import type { Cliente } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { haProblemi, ordinaClienti } from './ordina.js';

const cliente = (ragioneSociale: string, extra: Partial<Cliente>): Cliente => ({
  tenantId: '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  ragioneSociale,
  sedi: 1,
  punti: 3,
  puntiDaConfigurare: 0,
  ncAperte: 0,
  ncGravi: 0,
  mancati: 0,
  scadenze: 0,
  scadute: 0,
  valoriEsempio: 0,
  riesami: 0,
  daApprovare: 0,
  stato: 'in_ordine',
  ...extra,
});

describe('ordinaClienti (F-403)', () => {
  it('prima chi ha più problemi, poi da configurare, poi in ordine', () => {
    const elenco = ordinaClienti([
      cliente('Zeta', {}),
      cliente('Bar', { puntiDaConfigurare: 1, stato: 'da_configurare' }),
      cliente('Osteria', { mancati: 2, stato: 'attenzione' }),
      cliente('Trattoria', { ncAperte: 20, puntiDaConfigurare: 2, stato: 'attenzione' }),
      cliente('Alfa', {}),
    ]);
    expect(elenco.map((c) => c.ragioneSociale)).toEqual([
      'Trattoria',
      'Osteria',
      'Bar',
      'Alfa',
      'Zeta',
    ]);
  });

  it('F-430: per colonna, nei due versi; le NC gravi contano prima di tutte le aperte', () => {
    const elenco = [
      cliente('Alfa', { ncAperte: 5, stato: 'attenzione' }),
      cliente('Bar', { ncAperte: 1, ncGravi: 1, stato: 'attenzione' }),
      cliente('Zeta', { daApprovare: 2 }),
    ];
    const nomi = (v: { ragioneSociale: string }[]) => v.map((c) => c.ragioneSociale);
    expect(nomi(ordinaClienti(elenco, { chiave: 'nc', direzione: 'desc' }))).toEqual([
      'Bar',
      'Alfa',
      'Zeta',
    ]);
    expect(nomi(ordinaClienti(elenco, { chiave: 'nc', direzione: 'asc' }))).toEqual([
      'Zeta',
      'Alfa',
      'Bar',
    ]);
    expect(nomi(ordinaClienti(elenco, { chiave: 'azienda', direzione: 'desc' }))).toEqual([
      'Zeta',
      'Bar',
      'Alfa',
    ]);
    expect(nomi(ordinaClienti(elenco, { chiave: 'approvazioni', direzione: 'desc' }))[0]).toBe(
      'Zeta',
    );
  });

  it('F-430: «solo con problemi» comprende valori di esempio, riesami e approvazioni', () => {
    expect(haProblemi(cliente('A', {}))).toBe(false);
    expect(haProblemi(cliente('A', { valoriEsempio: 1 }))).toBe(true);
    expect(haProblemi(cliente('A', { riesami: 1 }))).toBe(true);
    expect(haProblemi(cliente('A', { daApprovare: 1 }))).toBe(true);
    expect(haProblemi(cliente('A', { puntiDaConfigurare: 1, stato: 'da_configurare' }))).toBe(true);
  });
});
