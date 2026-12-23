import type { Cliente } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { giorniDallUltima, haProblemi, ordinaClienti } from './ordina.js';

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
  attesi: 0,
  ultimaRegistrazione: null,
  registrazioniFerme: false,
  ncGravePiuVecchia: null,
  ncPiuVecchia: null,
  scadutaPiuVecchia: null,
  stato: 'in_ordine',
  ...extra,
});

describe('registrazioni ferme (F-433)', () => {
  it('dopo le NC, prima dei controlli mancati; ordinabile dal fermo da più tempo', () => {
    const ferma = cliente('Ferma', {
      registrazioniFerme: true,
      ultimaRegistrazione: '2026-12-10T10:00:00.000Z',
      stato: 'attenzione',
    });
    const mancati = cliente('Mancati', {
      mancati: 3,
      ultimaRegistrazione: '2026-12-22T10:00:00.000Z',
      stato: 'attenzione',
    });
    const nc = cliente('Nc', { ncAperte: 1, stato: 'attenzione' });
    expect(ordinaClienti([mancati, ferma, nc]).map((c) => c.ragioneSociale)).toEqual([
      'Nc',
      'Ferma',
      'Mancati',
    ]);
    expect(
      ordinaClienti([mancati, ferma, nc], { chiave: 'ultima', direzione: 'desc' }).map(
        (c) => c.ragioneSociale,
      ),
    ).toEqual(['Nc', 'Ferma', 'Mancati']);
  });

  it('giorni di calendario in ora italiana dall’ultima registrazione', () => {
    const adesso = new Date('2026-12-23T08:00:00Z');
    expect(giorniDallUltima(cliente('A', {}), adesso)).toBeNull();
    const c = (iso: string) => giorniDallUltima(cliente('A', { ultimaRegistrazione: iso }), adesso);
    expect(c('2026-12-23T06:00:00.000Z')).toBe(0);
    // 23:30 UTC del 22 è già il 23 a Roma.
    expect(c('2026-12-22T23:30:00.000Z')).toBe(0);
    expect(c('2026-12-22T10:00:00.000Z')).toBe(1);
    expect(c('2026-12-17T10:00:00.000Z')).toBe(6);
  });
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
