/** F-234: impronta SHA-256 dei file da caricare, anche con i `File` di jsdom. */
import { describe, expect, it } from 'vitest';
import { sha256 } from './file.js';

describe('sha256', () => {
  it('calcola l’impronta di un File creato nel DOM (vettore di prova "abc")', async () => {
    const file = new File([new TextEncoder().encode('abc')], 'prova.txt', { type: 'text/plain' });
    expect(await sha256(file)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('file vuoto', async () => {
    expect(await sha256(new Blob([]))).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
});
