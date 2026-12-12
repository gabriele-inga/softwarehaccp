import { describe, expect, it } from 'vitest';
import {
  crc32,
  documentoDocx,
  fileDelContenuto,
  schemaContenutoTesto,
  segmentiInLinea,
  zipNonCompresso,
  type ContenutoTesto,
} from './testi-documento.js';

/** Lettore minimo dello ZIP non compresso (directory centrale). */
function leggiZip(z: Uint8Array): Map<string, string> {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
  const fine = z.length - 22;
  expect(v.getUint32(fine, true)).toBe(0x06054b50);
  const n = v.getUint16(fine + 10, true);
  let p = v.getUint32(fine + 16, true);
  const out = new Map<string, string>();
  const dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const dim = v.getUint32(p + 24, true);
    const lungNome = v.getUint16(p + 28, true);
    const locale = v.getUint32(p + 42, true);
    const nome = dec.decode(z.subarray(p + 46, p + 46 + lungNome));
    const inizio = locale + 30 + v.getUint16(locale + 26, true);
    const dati = z.subarray(inizio, inizio + dim);
    expect(crc32(dati)).toBe(v.getUint32(p + 16, true));
    out.set(nome, dec.decode(dati));
    p += 46 + lungNome;
  }
  return out;
}

const contenuto: ContenutoTesto = {
  blocchi: [
    { tipo: 'titolo', livello: 1, testo: 'Scopo' },
    { tipo: 'paragrafo', testo: 'Pulire **sempre** <le> superfici & i piani' },
    { tipo: 'elenco', numerato: true, voci: ['Primo', 'Secondo'] },
    {
      tipo: 'tabella',
      righe: [
        ['Zona', 'Frequenza'],
        ['Cucina', 'Quotidiana'],
      ],
    },
    { tipo: 'immagine', fileId: '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', didascalia: 'Schema' },
    { tipo: 'immagine', fileId: '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', didascalia: '' },
  ],
};

describe('documenti scritti nel software (F-238)', () => {
  it('CRC-32 di riferimento', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('grassetto in linea; asterischi spaiati restano testo', () => {
    expect(segmentiInLinea('a **b** c')).toEqual([
      { testo: 'a ', grassetto: false },
      { testo: 'b', grassetto: true },
      { testo: ' c', grassetto: false },
    ]);
    expect(segmentiInLinea('2 * 3 **')).toEqual([{ testo: '2 * 3 **', grassetto: false }]);
  });

  it('ZIP leggibile con nomi UTF-8 e CRC corretti', () => {
    const z = zipNonCompresso([
      { nome: 'à.txt', dati: new TextEncoder().encode('ciao') },
      { nome: 'b/c.txt', dati: new Uint8Array() },
    ]);
    expect([...leggiZip(z)]).toEqual([
      ['à.txt', 'ciao'],
      ['b/c.txt', ''],
    ]);
  });

  it('file Word con stili, testo protetto, tabella e solo le immagini con i dati', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const docx = documentoDocx(
      'Procedura <pulizie>',
      contenuto,
      new Map([
        [
          '6a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
          { dati: png, tipo: 'png', larghezza: 2000, altezza: 1000 },
        ],
      ]),
    );
    const parti = leggiZip(docx);
    expect([...parti.keys()]).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
      'word/styles.xml',
      'word/_rels/document.xml.rels',
      'word/media/immagine1.png',
    ]);
    const doc = parti.get('word/document.xml') ?? '';
    expect(doc).toContain('Procedura &lt;pulizie&gt;');
    expect(doc).toContain('<w:pStyle w:val="Titolo1"/>');
    expect(doc).toContain('<w:b/></w:rPr><w:t xml:space="preserve">sempre</w:t>');
    expect(doc).toContain('&lt;le&gt; superfici &amp; i piani');
    expect(doc).toContain('1.\tPrimo');
    expect(doc.match(/<w:tc>/g)).toHaveLength(4);
    // Larghezza ridotta a 16 cm, proporzioni mantenute; la seconda immagine (senza dati) no.
    expect(doc).toContain('<wp:extent cx="5760000" cy="2880000"/>');
    expect(doc.match(/<w:drawing>/g)).toHaveLength(1);
    expect(parti.get('word/_rels/document.xml.rels')).toContain('Target="media/immagine1.png"');
  });

  it('schema: niente blocchi sconosciuti né tabelle irregolari; file delle immagini', () => {
    expect(schemaContenutoTesto.safeParse(contenuto).success).toBe(true);
    expect(
      schemaContenutoTesto.safeParse({ blocchi: [{ tipo: 'html', testo: '<script>' }] }).success,
    ).toBe(false);
    expect(
      schemaContenutoTesto.safeParse({ blocchi: [{ tipo: 'tabella', righe: [['a', 'b'], ['c']] }] })
        .success,
    ).toBe(false);
    expect(fileDelContenuto(contenuto)).toHaveLength(2);
  });
});
