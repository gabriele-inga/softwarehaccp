import { describe, expect, it } from 'vitest';
import { classi } from './classi.js';

describe('classi', () => {
  it('unisce le classi e scarta i valori condizionali falsi', () => {
    const attivo = false;
    expect(classi('btn', attivo && 'btn-attivo', undefined, null, '', 'grande')).toBe('btn grande');
  });

  it('risolve i conflitti tra utility Tailwind a favore dell’ultima', () => {
    expect(classi('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('restituisce stringa vuota senza classi', () => {
    expect(classi()).toBe('');
  });
});
