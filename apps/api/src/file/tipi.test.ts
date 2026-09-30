import { describe, expect, it } from 'vitest';
import { contenutoDelTipo } from './tipi.js';

const b = (...x: (number | string)[]) =>
  Buffer.concat(x.map((v) => (typeof v === 'string' ? Buffer.from(v) : Buffer.from([v]))));

describe('riconoscimento del tipo dai primi byte', () => {
  it.each([
    ['application/pdf', b('%PDF-1.4 ...')],
    ['image/jpeg', b(0xff, 0xd8, 0xff, 0xdb, 'x')],
    ['image/png', b(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 'x')],
    ['image/webp', b('RIFF', 0, 0, 0, 0, 'WEBPVP8 ')],
  ] as const)('%s riconosciuto', (tipo, dati) => {
    expect(contenutoDelTipo(dati, tipo)).toBe(true);
  });

  it('contenuti che non corrispondono al tipo dichiarato', () => {
    expect(contenutoDelTipo(b('<svg xmlns="http://www.w3.org/2000/svg">'), 'image/png')).toBe(
      false,
    );
    expect(contenutoDelTipo(b('MZ', 0x90, 0), 'application/pdf')).toBe(false);
    expect(contenutoDelTipo(b('%PDF-1.4'), 'image/jpeg')).toBe(false);
    expect(contenutoDelTipo(b('RIFF', 0, 0, 0, 0, 'WAVE'), 'image/webp')).toBe(false);
    expect(contenutoDelTipo(Buffer.alloc(0), 'image/jpeg')).toBe(false);
  });
});
