import { describe, expect, it } from 'vitest';
import { collegamentoEmail, collegamentoTelefono } from './contatti.js';

describe('collegamenti ai contatti', () => {
  it.each([
    ['+39 055 000 0000', 'tel:+390550000000'],
    ['(+39) 055-000.0000', 'tel:+390550000000'],
    ['055 000 0000', 'tel:0550000000'],
    // Due numeri, un interno, testo o niente: non si indovina.
    ['055 000 0000 / 333 000 0000', null],
    ['055 000 0000 int. 4', null],
    ['chiedere in cucina', null],
    ['+', null],
    ['', null],
    ['055;ext=9', null],
    ['javascript:alert(1)', null],
    [null, null],
  ])('telefono %s', (scritto, atteso) => {
    expect(collegamentoTelefono(scritto)).toBe(atteso);
  });

  it.each([
    ['a@example.test', 'mailto:a@example.test'],
    ['a+b@example.test', 'mailto:a%2Bb@example.test'],
    ['a@example.test?bcc=b@example.test', null],
    ['a@example.test&body=ciao', null],
    ['a@example.test,b@example.test', null],
    ['a@example.test%0Abcc:b@example.test', null],
    ['non è una email', null],
    ['', null],
    [null, null],
  ])('email %s', (scritta, attesa) => {
    expect(collegamentoEmail(scritta)).toBe(attesa);
  });
});
