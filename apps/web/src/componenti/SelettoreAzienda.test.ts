/** F-269: sigla dell'azienda nel selettore «di negozio». */
import { describe, expect, it } from 'vitest';
import { siglaAzienda } from './SelettoreAzienda.js';

describe('siglaAzienda', () => {
  it.each([
    ['Trattoria da Esempio S.r.l.', 'TE'],
    ['Zafferano Bistrot (demo)', 'ZB'],
    ['Bar Aurora', 'BA'],
    ['Osteria Avvio E2E', 'OA'],
    ['Pizzeria del Corso SRL', 'PC'],
    ['La Bottega di Anna & C. s.n.c.', 'BA'],
    ['Ristorante', 'R'],
    ['àncora srl', 'À'],
  ])('%s → %s', (ragioneSociale, sigla) => {
    expect(siglaAzienda(ragioneSociale)).toBe(sigla);
  });

  it('senza parole utili usa la prima lettera, e mai una stringa vuota', () => {
    expect(siglaAzienda('S.r.l.')).toBe('S');
    expect(siglaAzienda('   ')).toBe('?');
  });
});
