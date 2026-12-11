import { describe, expect, it } from 'vitest';
import { csv } from './csv.js';

const riga = (valori: unknown[]) => csv(['a'], [valori]).split('\r\n')[1];

describe('csv: difesa dalla formula injection', () => {
  it('apostrofo davanti ai testi che iniziano con = + - @, tabulazione o a capo', () => {
    expect(riga(['=1+1', '+39 333', '-x', '@SOMMA(A1)', '\tx'])).toBe(
      "'=1+1;'+39 333;'-x;'@SOMMA(A1);'\tx",
    );
    // Il ritorno a capo resta tra virgolette, con l'apostrofo dentro.
    expect(riga(['\n=1'])).toBe(`"'\n=1"`);
    // Anche con il punto e virgola: prima l'apostrofo, poi le virgolette.
    expect(riga(['=A1;B1'])).toBe(`"'=A1;B1"`);
  });

  it('numeri negativi e testi normali invariati', () => {
    expect(riga([-5, -0.5, 'Pasta = buona', 'a-b', null, 0])).toBe('-5;-0.5;Pasta = buona;a-b;;0');
  });
});
