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
    [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      b('PK', 3, 4, 20, 0, '[Content_Types].xml', 'word/document.xml'),
    ],
    ['application/msword', b(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0)],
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
    // F-174: uno ZIP qualsiasi non è un documento Word.
    expect(
      contenutoDelTipo(
        b('PK', 3, 4, 20, 0, 'cartella/file.txt'),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ),
    ).toBe(false);
    expect(contenutoDelTipo(b('%PDF-1.4'), 'application/msword')).toBe(false);
  });
});
