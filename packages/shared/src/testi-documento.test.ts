import { describe, expect, it } from 'vitest';
import { MODELLI_DOCUMENTO_PIATTAFORMA } from './modelli-documento.js';
import {
  contenutoDaModello,
  crc32,
  documentoDocx,
  fileDelContenuto,
  MASSIMO_BLOCCHI_TESTO,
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

describe('contenuto dell’editor da un modello di documento (F-251)', () => {
  it('sezioni come titoli, testo in paragrafi, campi da completare e tabelle vuote', () => {
    const c = contenutoDaModello([
      {
        titolo: 'Scopo',
        testo: 'Primo paragrafo.\n\nSecondo paragrafo.',
        campi: [
          {
            id: 'scopo',
            etichetta: 'Scopo **del** documento',
            tipo: 'testo_lungo',
            obbligatorio: true,
          },
          {
            id: 'resp',
            etichetta: 'Responsabilità',
            tipo: 'tabella',
            obbligatorio: false,
            colonne: ['Ruolo', 'Compito'],
          },
        ],
      },
    ]);
    expect(c.blocchi).toEqual([
      { tipo: 'titolo', livello: 2, testo: 'Scopo' },
      { tipo: 'paragrafo', testo: 'Primo paragrafo.' },
      { tipo: 'paragrafo', testo: 'Secondo paragrafo.' },
      { tipo: 'paragrafo', testo: '**Scopo del documento:** ' },
      { tipo: 'titolo', livello: 3, testo: 'Responsabilità' },
      {
        tipo: 'tabella',
        righe: [
          ['Ruolo', 'Compito'],
          ['', ''],
        ],
      },
    ]);
    expect(schemaContenutoTesto.safeParse(c).success).toBe(true);
  });

  it('ogni modello della piattaforma dà un contenuto valido; i testi lunghi si spezzano', () => {
    for (const m of MODELLI_DOCUMENTO_PIATTAFORMA) {
      const c = contenutoDaModello(m.sezioni);
      expect(schemaContenutoTesto.safeParse(c).success).toBe(true);
      expect(c.blocchi.filter((b) => b.tipo === 'titolo' && b.livello === 2)).toHaveLength(
        m.sezioni.length,
      );
    }
    const lungo = contenutoDaModello([{ titolo: 'A', testo: 'x'.repeat(9000), campi: [] }]);
    expect(lungo.blocchi).toHaveLength(3);
    expect(schemaContenutoTesto.safeParse(lungo).success).toBe(true);
    const tanti = contenutoDaModello(
      Array.from({ length: 30 }, (_, i) => ({
        titolo: `S${String(i)}`,
        testo: null,
        campi: Array.from({ length: 50 }, (_, j) => ({
          id: `c${String(i)}-${String(j)}`,
          etichetta: 'Campo',
          tipo: 'testo' as const,
          obbligatorio: false,
        })),
      })),
    );
    expect(tanti.blocchi).toHaveLength(MASSIMO_BLOCCHI_TESTO);
  });
});
